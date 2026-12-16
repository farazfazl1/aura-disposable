import { isPayKingsLiveHost } from "@/lib/paykings"
import { forwardPayKingsRequest } from "@/lib/paykings-edge-proxy"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export function POST(request: Request) {
  if (!isPayKingsLiveHost(request.headers.get("host"))) {
    return Response.json({ error: "Webhook is unavailable." }, { status: 404 })
  }
  return forwardPayKingsRequest(request, "webhook")
}
