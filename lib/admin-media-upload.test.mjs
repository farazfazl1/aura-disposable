import assert from "node:assert/strict"
import test from "node:test"
import { registerHooks } from "node:module"

// Exercise the real route with already parsed multipart entries, as a server
// adapter can provide these even when its JavaScript realm has no global File.
const auth = `data:text/javascript,${encodeURIComponent(`
  export class AdminError extends Error {
    constructor(message, status = 400) { super(message); this.status = status }
  }
  export const requireAdmin = async () => ({})
  export const adminJson = (data, status) => Response.json(data, { status })
  export const adminFailure = error => Response.json({ error: error.message }, { status: error.status ?? 503 })
`)}`
const media = `data:text/javascript,${encodeURIComponent(`
  export const listMedia = async () => []
  export const uploadMedia = async (access, file, kind) => ({
    kind, name: file.name, size: file.size, bytes: Array.from(new Uint8Array(await file.arrayBuffer())),
  })
`)}`
const aliases = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/server/admin-auth") return nextResolve(auth, context)
    if (specifier === "@/lib/server/catalog-media") return nextResolve(media, context)
    if (specifier.startsWith("@/lib/")) return nextResolve(new URL(`./${specifier.slice("@/lib/".length)}.ts`, import.meta.url).href, context)
    return nextResolve(specifier, context)
  },
})
const { POST } = await import("../app/api/admin/media/route.ts")
aliases.deregister()

async function parsedRequest(file) {
  const form = new FormData()
  form.set("kind", "listing")
  if (typeof file === "string") form.set("file", file)
  else if (file) form.set("file", file, "cover.png")
  const request = new Request("https://example.test/api/admin/media", { method: "POST", body: form })
  const parsed = await request.formData()
  request.formData = async () => parsed
  return request
}

test("multipart upload accepts a file and rejects absent or text entries without a global File", async () => {
  const valid = await parsedRequest(new Blob([Uint8Array.of(1, 2, 3)], { type: "image/png" }))
  const absent = await parsedRequest()
  const text = await parsedRequest("cover.png")
  const fileGlobal = Object.getOwnPropertyDescriptor(globalThis, "File")
  delete globalThis.File
  try {
    const response = await POST(valid)
    assert.equal(response.status, 201)
    assert.deepEqual(await response.json(), { kind: "listing", name: "cover.png", size: 3, bytes: [1, 2, 3] })
    for (const request of [absent, text]) {
      const rejected = await POST(request)
      assert.equal(rejected.status, 400)
      assert.deepEqual(await rejected.json(), { error: "Choose an image and its intended use." })
    }
  } finally {
    if (fileGlobal) Object.defineProperty(globalThis, "File", fileGlobal)
  }
})
