import { auraSupabaseUrl } from "@/lib/aura-project"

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
    const body = request.method === "POST" ? await request.arrayBuffer() : undefined
    if (body && body.byteLength > maxBytes) return tooLarge()
    if (body) headers.set("Content-Type", "application/json")

    const result = await fetch(url, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(request.method === "GET" ? 8_000 : 25_000),
    })
    if (result.headers.get("x-aura-payment-service") !== "supabase") throw new Error("Payment service is unavailable")
    return new Response(result.body, {
      status: result.status,
      headers: { "Cache-Control": "no-store", "Content-Type": "application/json" },
    })
  } catch {
    return Response.json({ error: "Payment service is temporarily unavailable." }, { status: 503 })
  }
}
