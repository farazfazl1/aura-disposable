import { z } from "zod"
import { MAX_IMAGE_BYTES, MAX_IMAGE_MB, mediaKinds } from "@/lib/catalog-model"
import { AdminError, adminFailure, adminJson, requireAdmin } from "@/lib/server/admin-auth"
import { listMedia, uploadMedia } from "@/lib/server/catalog-media"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  try {
    return adminJson(await listMedia(await requireAdmin(request)))
  } catch (error) { return adminFailure(error) }
}

export async function POST(request: Request) {
  try {
    const access = await requireAdmin(request, true)
    if (Number(request.headers.get("content-length")) > MAX_IMAGE_BYTES + 32_000) {
      throw new AdminError(`Choose an image up to ${MAX_IMAGE_MB} MB.`, 413)
    }
    const form = await request.formData()
    const kind = z.enum(mediaKinds).safeParse(form.get("kind"))
    const file = form.get("file")
    // FormData returns a File, a string, or null; the hosting runtime may not expose File globally.
    if (!kind.success || file === null || typeof file === "string") throw new AdminError("Choose an image and its intended use.")
    const response = adminJson(await uploadMedia(access, file, kind.data), 201)
    if (new URL(request.url).hostname === "deploy-preview-17--auradisposable.netlify.app") response.headers.set("X-Aura-QA-Node", process.version)
    return response
  } catch (error) {
    if (new URL(request.url).hostname === "deploy-preview-17--auradisposable.netlify.app" && error instanceof AdminError && error.cause instanceof Error) {
      return adminJson({ error: error.message, diagnostic: error.cause.message.slice(0, 1500), runtime: process.version, platform: `${process.platform}-${process.arch}` }, 503)
    }
    return adminFailure(error)
  }
}
