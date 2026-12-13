import { NextRequest, NextResponse } from "next/server"
import { isPayKingsLiveHost } from "@/lib/paykings"
import { getPayKingsLiveDatabase } from "@/lib/paykings-live"
import { parsePayKingsLiveSale, verifyPayKingsSignature } from "@/lib/paykings-webhook"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  const key = process.env.PAYKINGS_WEBHOOK_SIGNING_KEY
  if (!key || !isPayKingsLiveHost(request.headers.get("host"))) {
    return NextResponse.json({ error: "Webhook is unavailable." }, { status: 404 })
  }

  const body = Buffer.from(await request.arrayBuffer())
  if (body.length > 256_000) {
    return NextResponse.json({ error: "Webhook is too large." }, { status: 413 })
  }
  if (!verifyPayKingsSignature(body, request.headers.get("webhook-signature"), key)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 })
  }

  let payload: unknown
  try {
    payload = JSON.parse(body.toString("utf8"))
  } catch {
    return NextResponse.json({ error: "Invalid webhook body." }, { status: 400 })
  }
  const sale = parsePayKingsLiveSale(payload)
  if (sale.status === "ignored") return new Response(null, { status: 204 })
  if (sale.status === "invalid") {
    return NextResponse.json({ error: "Invalid PayKings sale event." }, { status: 400 })
  }

  try {
    const database = getPayKingsLiveDatabase()
    const { data, error } = await database.rpc("confirm_paykings_purchase", {
      p_order_id: sale.orderId,
      p_transaction_id: sale.transactionId,
      p_amount_cents: sale.amountCents,
      p_currency: sale.currency,
    })
    if (error) throw new Error("Could not register the PayKings order")
    if (data === "not_found") return new Response(null, { status: 204 })
    if (data === "mismatch") {
      console.error("PayKings payment mismatch", { orderId: sale.orderId, transactionId: sale.transactionId })
      return NextResponse.json({ error: "Payment does not match the order." }, { status: 409 })
    }
    return new Response(null, { status: 204 })
  } catch {
    console.error("PayKings order confirmation failed", { orderId: sale.orderId })
    return NextResponse.json({ error: "Order confirmation is temporarily unavailable." }, { status: 503 })
  }
}
