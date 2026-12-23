import type { NextRequest } from "next/server"
import { isPayKingsLiveHost, getPayKingsTestCheckout } from "@/lib/paykings"
import { forwardPayKingsRequest } from "@/lib/paykings-edge-proxy"
import { readPayKingsCheckout, startPayKingsCheckout } from "@/lib/paykings-handler"
import { payKingsTestOrders } from "@/lib/paykings-test"
import { isLocalPreview } from "@/lib/server/local-preview"
import { readPublicCatalog } from "@/lib/server/catalog"
import { readPublicStoreSettings } from "@/lib/server/store-settings"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export function GET(request: NextRequest) {
  const host = request.headers.get("host")
  if (isLocalPreview(host)) return readPayKingsCheckout(request, { mode: "manual" })
  if (isPayKingsLiveHost(host)) return forwardPayKingsRequest(request, "checkout")
  const checkout = getPayKingsTestCheckout(host)
  return readPayKingsCheckout(request, checkout, checkout.mode === "test" ? payKingsTestOrders.find : undefined)
}

export function POST(request: NextRequest) {
  const host = request.headers.get("host")
  if (isLocalPreview(host)) return Response.json({ error: "Card payments are disabled in the local admin preview." }, { status: 503 })
  if (isPayKingsLiveHost(host)) return forwardPayKingsRequest(request, "checkout")
  return startPayKingsCheckout(request, {
    checkout: getPayKingsTestCheckout(host),
    origin: `${request.nextUrl.protocol}//${host}`,
    apiKey: process.env.PAYKINGS_TEST_API_KEY,
    orders: payKingsTestOrders,
    readProducts: readPublicCatalog,
    readSettings: readPublicStoreSettings,
  })
}
