import { readPublicStoreSettings } from "@/lib/server/store-settings"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    return Response.json(await readPublicStoreSettings(), { headers: { "Cache-Control": "no-store" } })
  } catch {
    return Response.json({ error: "Store settings are temporarily unavailable." }, { status: 503 })
  }
}
