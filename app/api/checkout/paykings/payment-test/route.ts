import { forwardPayKingsRequest } from "@/lib/paykings-edge-proxy"
import { isPayKingsLiveHost } from "@/lib/paykings"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function forward(request: Request) {
  if (!isPayKingsLiveHost(request.headers.get("host"))) {
    return Response.json({ error: "This payment link is unavailable." }, { status: 404 })
  }
  return forwardPayKingsRequest(request, "payment-test")
}

export const GET = forward
export const POST = forward
