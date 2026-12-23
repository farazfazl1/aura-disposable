import { auraOrigin, auraSupabaseUrl } from "@/lib/aura-project"
import { checkoutItemsSchema } from "@/lib/order-quote"
import { isPaymentSample } from "@/lib/storeCatalog"

function retiredSampleOrder(body: ArrayBuffer) {
  try {
    const payload = JSON.parse(new TextDecoder().decode(body)) as { items?: unknown; attemptId?: unknown } | null
    const items = checkoutItemsSchema.safeParse(payload?.items)
    return items.success && items.data.some((item) => isPaymentSample(item.slug)) ? payload : null
  } catch {
    return null
  }
}

export async function forwardPayKingsRequest(request: Request, path: "checkout" | "webhook" | "payment-test" | "manual-order") {
  const url = new URL(`/functions/v1/aura-paykings/${path}`, auraSupabaseUrl)
  const attemptId = new URL(request.url).searchParams.get("attemptId")
  if (path === "checkout" && request.method === "GET" && attemptId !== null) {
    url.searchParams.set("attemptId", attemptId)
  }

  const headers = new Headers()
  const origin = request.headers.get("origin")
  const signature = request.headers.get("webhook-signature")
  const authorization = request.headers.get("authorization")
  if (path !== "webhook" && origin) headers.set("Origin", origin)
  if (path === "payment-test" && authorization) headers.set("Authorization", authorization)
  if (path === "webhook" && signature) headers.set("Webhook-Signature", signature)

  const maxBytes = path === "webhook" ? 256_000 : path === "payment-test" ? 8_000 : 64_000
  const tooLarge = () => Response.json({ error: path === "webhook" ? "Webhook is too large." : "The order is too large." }, { status: 413 })
  if (Number(request.headers.get("content-length")) > maxBytes) return tooLarge()

  try {
    let body = request.method === "POST" ? await request.arrayBuffer() : undefined
    if (body && body.byteLength > maxBytes) return tooLarge()
    let method = request.method
    const retired = body && (path === "checkout" || path === "manual-order") ? retiredSampleOrder(body) : null
    const unavailableSample = () => Response.json({ error: "The sample product is no longer available. Review your basket." }, { status: 400 })
    if (retired) {
      if (origin !== auraOrigin) return Response.json({ error: "Checkout must start from the Aura store." }, { status: 403 })
      if (path !== "checkout" || typeof retired.attemptId !== "string") return unavailableSample()
      // Only recover an existing receipt when an older basket still contains the retired sample.
      // Never forward a new sale for this product, even if the Edge Function has an older catalog.
      method = "GET"
      body = undefined
      url.searchParams.set("attemptId", retired.attemptId)
    }
    if (body) headers.set("Content-Type", "application/json")

    const result = await fetch(url, {
      method,
      headers,
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(method === "GET" ? 8_000 : 25_000),
    })
    if (result.headers.get("x-aura-payment-service") !== "supabase") throw new Error("Payment service is unavailable")
    if (retired && result.status === 404) return unavailableSample()
    return new Response(result.body, {
      status: result.status,
      headers: { "Cache-Control": "no-store", "Content-Type": "application/json" },
    })
  } catch {
    return Response.json({ error: "Payment service is temporarily unavailable." }, { status: 503 })
  }
}
