import { z } from "zod"
import { checkoutAddressSchema, deliveryAddressSchema, formatCheckoutAddress, zipCodeSchema } from "@/lib/checkout-address"
import { createPayKingsOrderId, submitPayKingsPayment } from "@/lib/paykings"
import { calculateCheckoutTotal, noCheckoutCharges, type PayKingsCheckout, type PayKingsOrder, type PayKingsResult } from "@/lib/paykings-checkout"
import { basketItemUnitPrice, calculateBasketPricing, MAX_ORDER_QUANTITY, MINIMUM_ORDER_TOTAL, PERMANENT_DISCOUNT_PERCENT } from "@/lib/pricing"
import { isStoreFormatAvailable, STORE_PRODUCTS } from "@/lib/storeCatalog"

export type PayKingsReservation = {
  order_id: string
  attempt_id: string
  fingerprint: string
  amount_cents: number
  order_details: object
}

export type PayKingsOrders = {
  find(attemptId: string): Promise<PayKingsOrder | null>
  reserve(order: PayKingsReservation): Promise<PayKingsOrder | null>
  record(order: PayKingsOrder, result: Awaited<ReturnType<typeof submitPayKingsPayment>>): Promise<PayKingsOrder>
}

const phone = /^\+?1?\s?\(?[2-9]\d{2}\)?[\s.\-]?\d{3}[\s.\-]?\d{4}$/
const attemptIdSchema = z.string().uuid()
const checkoutSchema = z.object({
  attemptId: attemptIdSchema,
  paymentToken: z.string().trim().min(1).max(256),
  expectedAmountCents: z.number().int().positive().optional(),
  billingZip: zipCodeSchema.optional(),
  billingAddress: checkoutAddressSchema.optional(),
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().regex(phone).max(35),
  address: z.union([deliveryAddressSchema, z.string().trim().min(1).max(300)]),
  deliveryArea: z.literal("orange-county"),
  items: z.array(z.object({
    slug: z.string().trim().toLowerCase().min(1).max(80),
    format: z.string().trim().toLowerCase().min(1).max(12),
    color: z.string().trim().min(1).max(60).optional(),
    quantity: z.number().int().min(1).max(MAX_ORDER_QUANTITY),
  })).min(1).max(MAX_ORDER_QUANTITY),
})

export function payKingsOrderResponse(order: PayKingsOrder) {
  const result: PayKingsResult = {
    orderId: order.order_id,
    amountCents: order.amount_cents,
    status: order.status,
  }
  return Response.json(result, {
    status: order.status === "processing" || order.status === "unknown" ? 202 : 200,
    headers: { "Cache-Control": "no-store" },
  })
}

export async function readPayKingsCheckout(
  request: Request,
  checkout: PayKingsCheckout,
  findOrder?: PayKingsOrders["find"],
) {
  const attemptId = new URL(request.url).searchParams.get("attemptId")
  if (attemptId === null) return Response.json(checkout, { headers: { "Cache-Control": "no-store" } })
  const attempt = attemptIdSchema.safeParse(attemptId)
  if (!attempt.success) {
    return Response.json({ error: "Order reference is missing." }, { status: 400 })
  }

  try {
    const order = await findOrder?.(attempt.data)
    if (order) return payKingsOrderResponse(order)
    return Response.json({ error: "Order was not found." }, { status: 404 })
  } catch {
    return Response.json({ error: "Order status is temporarily unavailable." }, { status: 503 })
  }
}

export async function startPayKingsCheckout(
  request: Request,
  { checkout, apiKey, origin, orders }: {
    checkout: PayKingsCheckout
    apiKey?: string
    origin: string
    orders?: PayKingsOrders
  },
) {
  if ((checkout.mode !== "live" && checkout.mode !== "test") || !apiKey || !orders) {
    return Response.json({ error: "Online payment is currently unavailable." }, { status: 503 })
  }
  if (request.headers.get("origin") !== origin) {
    return Response.json({ error: "Checkout must start from the Aura store." }, { status: 403 })
  }
  const mode = checkout.mode

  const rawBody = await request.text()
  if (rawBody.length > 64_000) {
    return Response.json({ error: "The order is too large." }, { status: 413 })
  }
  let body: unknown
  try {
    body = JSON.parse(rawBody)
  } catch {
    return Response.json({ error: "The order could not be read." }, { status: 400 })
  }
  const parsed = checkoutSchema.safeParse(body)
  if (!parsed.success) {
    return Response.json({ error: "Check the delivery details and basket, then try again." }, { status: 400 })
  }

  const { attemptId, paymentToken, expectedAmountCents, billingZip, billingAddress, items, ...customer } = parsed.data
  const deliveryAddress = typeof customer.address === "string" ? undefined : customer.address
  const cardAddress = billingAddress ?? deliveryAddress
  const quantity = items.reduce((sum, item) => sum + item.quantity, 0)
  if (quantity > MAX_ORDER_QUANTITY) {
    return Response.json({ error: `An order can contain up to ${MAX_ORDER_QUANTITY} items.` }, { status: 400 })
  }

  const { pricing, paymentTest, amountToMinimum } = calculateBasketPricing(items)
  if (amountToMinimum > 0) {
    return Response.json({ error: `The minimum order is $${MINIMUM_ORDER_TOTAL} after discounts.` }, { status: 400 })
  }
  const totals = calculateCheckoutTotal(Math.round(pricing.total * 100), paymentTest ? noCheckoutCharges : checkout.charges)
  if (mode === "live" && totals.totalCents !== expectedAmountCents) {
    return Response.json({ error: "The order total changed. Reopen checkout to review the amount." }, { status: 400 })
  }
  if (checkout.billingZipRequired && !cardAddress && !billingZip) {
    return Response.json({ error: "Enter the ZIP code for the card billing address." }, { status: 400 })
  }

  const lines = items.map((item) => {
    const product = STORE_PRODUCTS.find((entry) => entry.slug === item.slug)
    if (!product || !isStoreFormatAvailable(item.slug, item.format)) return null

    const colors = product.colors ?? []
    const color = colors.find((option) => option.name.toLowerCase() === item.color?.toLowerCase())
    if (item.color && !color) return null

    return {
      ...item,
      name: product.name,
      color: color?.name ?? colors[0]?.name,
      unitPrice: basketItemUnitPrice(item.slug, pricing.unitPrice),
    }
  })
  const validLines = lines.filter((line) => line !== null)
  if (validLines.length !== lines.length) {
    return Response.json({ error: "One of the selected products or variants is unavailable." }, { status: 400 })
  }

  const order = {
    customer: typeof customer.address === "string"
      ? customer
      : { ...customer, address: formatCheckoutAddress(customer.address) },
    items: validLines,
    pricing,
    currency: "USD",
  }
  const orderDetails = mode === "test" ? { ...order, deliveryAddress } : {
    ...order,
    quantity,
    totals,
    productName: validLines.map((line) => `${line.quantity}× ${line.name} ${line.format}${line.color ? ` ${line.color}` : ""}`).join(", "),
    deliveryNote: JSON.stringify({
      kind: "basket_order",
      ...(paymentTest && { paymentTest: true }),
      volumeSubtotal: pricing.volumeSubtotal,
      permanentDiscount: pricing.permanentDiscount,
      discountPercent: PERMANENT_DISCOUNT_PERCENT,
      shipping: totals.shippingCents / 100,
      tax: totals.taxCents / 100,
      subtotal: totals.totalCents / 100,
      deliveryAddress,
      items: validLines.map((line) => ({ ...line, lineTotal: line.unitPrice * line.quantity })),
    }),
  }
  const fingerprintPayload = JSON.stringify(billingAddress ? { ...orderDetails, billingAddress } : orderDetails)
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(fingerprintPayload))
  const fingerprint = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
  const orderId = createPayKingsOrderId()
  return chargePayKingsOrder(orders, {
    order_id: orderId,
    attempt_id: attemptId,
    fingerprint,
    amount_cents: totals.totalCents,
    order_details: orderDetails,
  }, { apiKey, totals, paymentToken, mode, billingZip, billingAddress: cardAddress, deliveryAddress })
}

export async function chargePayKingsOrder(
  orders: PayKingsOrders,
  order: PayKingsReservation,
  paymentInput: Omit<Parameters<typeof submitPayKingsPayment>[0], "orderId">,
) {
  try {
    const reserved = await orders.reserve(order)
    if (!reserved) {
      const existing = await orders.find(order.attempt_id)
      if (!existing || existing.fingerprint !== order.fingerprint) {
        return Response.json({ error: "This checkout attempt belongs to an earlier order." }, { status: 409 })
      }
      return payKingsOrderResponse(existing)
    }

    const payment = await submitPayKingsPayment({ ...paymentInput, orderId: order.order_id })
    return payKingsOrderResponse(await orders.record(reserved, payment))
  } catch {
    console.error("PayKings checkout could not update the order", { orderId: order.order_id, mode: paymentInput.mode })
    return Response.json({ error: "Checkout could not confirm the order. Check its status before trying again." }, { status: 503 })
  }
}
