import { z } from "zod"
import { payKingsOrderId, payKingsTransactionId } from "@/lib/paykings"

const notification = z.object({
  event_type: z.string(),
  event_body: z.unknown(),
})

const sale = z.object({
  order_id: z.string().regex(payKingsOrderId),
  transaction_id: z.string().regex(payKingsTransactionId),
  transaction_type: z.literal("cc"),
  currency: z.literal("USD"),
  features: z.object({ is_test_mode: z.boolean() }),
  action: z.object({
    action_type: z.literal("sale"),
    success: z.union([z.literal("1"), z.literal(1)]),
    amount: z.string().regex(/^\d{1,8}(?:\.\d{1,2}0{0,2})?$/),
  }),
})

async function verifyPayKingsSignature(body: Uint8Array, header: string | null, key: string) {
  const signature = header?.match(/^\s*t=([^,\s]{1,128})\s*,\s*s=([a-f0-9]{64})\s*$/i)
  if (!signature) return false
  const encoder = new TextEncoder()
  const prefix = encoder.encode(`${signature[1]}.`)
  const message = new Uint8Array(prefix.length + body.length)
  message.set(prefix)
  message.set(body, prefix.length)
  const received = Uint8Array.from(signature[2].match(/../g)!, (byte) => Number.parseInt(byte, 16))
  const hmac = await crypto.subtle.importKey("raw", encoder.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["verify"])
  return crypto.subtle.verify("HMAC", hmac, received, message)
}

export function parsePayKingsLiveSale(payload: unknown) {
  const parsed = notification.safeParse(payload)
  if (!parsed.success) return { status: "invalid" } as const
  if (parsed.data.event_type !== "transaction.sale.success") {
    return { status: "ignored" } as const
  }
  const reference = z.object({ order_id: z.string() }).safeParse(parsed.data.event_body)
  if (!reference.success || !payKingsOrderId.test(reference.data.order_id)) {
    return { status: "ignored" } as const
  }
  const result = sale.safeParse(parsed.data.event_body)
  if (!result.success) return { status: "invalid" } as const
  const payment = result.data
  if (payment.features.is_test_mode) return { status: "ignored" } as const

  const [whole, fraction = ""] = payment.action.amount.split(".")
  const amountCents = Number(whole) * 100 + Number(fraction.padEnd(2, "0").slice(0, 2))
  return {
    status: "sale",
    orderId: payment.order_id,
    transactionId: payment.transaction_id,
    amountCents,
    currency: payment.currency,
  } as const
}

type LiveSale = Extract<ReturnType<typeof parsePayKingsLiveSale>, { status: "sale" }>

export async function receivePayKingsWebhook(
  request: Request,
  key: string | undefined,
  confirm: (sale: LiveSale) => Promise<"approved" | "not_found" | "mismatch">,
) {
  if (!key) return Response.json({ error: "Webhook is unavailable." }, { status: 404 })

  const body = new Uint8Array(await request.arrayBuffer())
  if (body.length > 256_000) return Response.json({ error: "Webhook is too large." }, { status: 413 })
  if (!await verifyPayKingsSignature(body, request.headers.get("webhook-signature"), key)) {
    return Response.json({ error: "Invalid webhook signature." }, { status: 401 })
  }

  let payload: unknown
  try {
    payload = JSON.parse(new TextDecoder().decode(body))
  } catch {
    return Response.json({ error: "Invalid webhook body." }, { status: 400 })
  }
  const sale = parsePayKingsLiveSale(payload)
  if (sale.status === "ignored") return new Response(null, { status: 204 })
  if (sale.status === "invalid") return Response.json({ error: "Invalid PayKings sale event." }, { status: 400 })

  try {
    const result = await confirm(sale)
    if (result === "mismatch") {
      console.error("PayKings payment mismatch", { orderId: sale.orderId, transactionId: sale.transactionId })
      return Response.json({ error: "Payment does not match the order." }, { status: 409 })
    }
    return new Response(null, { status: 204 })
  } catch {
    console.error("PayKings order confirmation failed", { orderId: sale.orderId })
    return Response.json({ error: "Order confirmation is temporarily unavailable." }, { status: 503 })
  }
}
