import { createHmac, timingSafeEqual } from "node:crypto"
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

export function verifyPayKingsSignature(body: Buffer, header: string | null, key: string) {
  const signature = header?.match(/^\s*t=([^,\s]{1,128})\s*,\s*s=([a-f0-9]{64})\s*$/i)
  if (!signature) return false
  const expected = createHmac("sha256", key).update(signature[1]).update(".").update(body).digest()
  return timingSafeEqual(expected, Buffer.from(signature[2], "hex"))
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
