import { readPublicCatalog } from "@/lib/server/catalog"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    return Response.json(await readPublicCatalog(), { headers: { "Cache-Control": "no-store" } })
  } catch {
    return Response.json({ error: "The product catalog is temporarily unavailable." }, { status: 503 })
  }
}
