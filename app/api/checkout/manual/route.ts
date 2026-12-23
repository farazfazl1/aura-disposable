import { isPayKingsLiveHost } from "@/lib/paykings"
import { forwardPayKingsRequest } from "@/lib/paykings-edge-proxy"
import { submitManualOrder } from "@/lib/manual-checkout"
import { isLocalPreview } from "@/lib/server/local-preview"
import { readPublicCatalog } from "@/lib/server/catalog"
import { readPublicStoreSettings } from "@/lib/server/store-settings"
import { insertLocalOrder } from "@/lib/server/local-data"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request) {
  const host = request.headers.get("host")
  if (isLocalPreview(host)) {
    return submitManualOrder(request, {
      origin: `http://${host}`,
      readProducts: readPublicCatalog,
      readSettings: readPublicStoreSettings,
      insert: insertLocalOrder,
    })
  }
  if (isPayKingsLiveHost(host)) return forwardPayKingsRequest(request, "manual-order")
  return Response.json({ error: "Order submission is unavailable on this host." }, { status: 503 })
}
