import { mediaKeyPattern, MEDIA_BUCKET } from "@/lib/server/catalog-media"
import { getLocalMedia } from "@/lib/server/local-data"
import { isLocalPreview } from "@/lib/server/local-preview"
import { supabasePublic } from "@/lib/server/supabase"
import { requireAdmin } from "@/lib/server/admin-auth"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  if (!mediaKeyPattern.test(key)) return new Response(null, { status: 404 })
  const mediaResponse = (body: Blob | ArrayBuffer, mime: string) => new Response(body, {
    headers: { "Content-Type": mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  })
  if (isLocalPreview(request.headers.get("host"))) {
    const media = await getLocalMedia(key)
    return media ? mediaResponse(Uint8Array.from(media.bytes).buffer, media.asset.mime) : new Response(null, { status: 404 })
  }
  const publicFile = await supabasePublic().storage.from(MEDIA_BUCKET).download(key)
  if (publicFile.data) return mediaResponse(publicFile.data, publicFile.data.type)
  try {
    const { database } = await requireAdmin(request)
    const file = await database?.storage.from(MEDIA_BUCKET).download(key)
    return file?.data ? mediaResponse(file.data, file.data.type) : new Response(null, { status: 404 })
  } catch {
    return new Response(null, { status: 404 })
  }
}
