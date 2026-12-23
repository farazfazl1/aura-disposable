import { z } from "zod"
import { deliveryAddressSchema, formatCheckoutAddress } from "@/lib/checkout-address"
import { calculateBasketPricing, MAX_ORDER_QUANTITY } from "@/lib/pricing"
import { minimumOrderMessage, type StoreSettings } from "@/lib/store-settings"
import {
  resolveVariant, productPriceCents, type StoreProduct,
} from "@/lib/storeCatalog"

export const checkoutItemsSchema = z.array(z.object({
  slug: z.string().trim().toLowerCase().min(1).max(80),
  format: z.string().trim().toLowerCase().min(1).max(12),
  colorId: z.string().trim().min(1).max(80).optional(),
  color: z.string().trim().min(1).max(60).optional(),
  quantity: z.number().int().min(1).max(MAX_ORDER_QUANTITY),
})).min(1).max(MAX_ORDER_QUANTITY)

export const orderCustomerSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().regex(/^\+?1?\s?\(?[2-9]\d{2}\)?[\s.\-]?\d{3}[\s.\-]?\d{4}$/).max(35),
  address: z.union([deliveryAddressSchema, z.string().trim().min(1).max(300)]),
  deliveryArea: z.literal("orange-county"),
})

export type CheckoutItem = z.infer<typeof checkoutItemsSchema>[number]

type QuoteError = { error: string }

export function quoteOrder(catalog: readonly StoreProduct[], items: CheckoutItem[], settings: StoreSettings) {
  const quantity = items.reduce((sum, item) => sum + item.quantity, 0)
  if (quantity > MAX_ORDER_QUANTITY) return { error: `An order can contain up to ${MAX_ORDER_QUANTITY} items.` } as QuoteError

  const products = new Map(catalog.map((product) => [product.slug, product]))
  const validated = []
  for (const item of items) {
    const product = products.get(item.slug)
    const variant = product && resolveVariant(product, item.format, item.colorId, item.color)
    if (!product || !variant) {
      return { error: "One of the selected products or variants is unavailable. Review your basket." } as QuoteError
    }
    validated.push({
      slug: item.slug, quantity: item.quantity, name: product.name,
      format: variant.format, color: variant.color?.name, colorId: variant.color?.id,
      priceCents: productPriceCents(product), discountPercent: product.discountPercent,
    })
  }
  const quote = calculateBasketPricing(validated)
  if (!quote.paymentTest && quote.regularQuantity < settings.minimumOrderQuantity) {
    return { error: minimumOrderMessage(settings.minimumOrderQuantity) } as QuoteError
  }
  const lines = validated.map((item, index) => {
    const line = quote.lines[index]
    return {
      ...item,
      baseUnitPrice: line.basePriceCents / 100,
      unitPrice: line.unitPriceCents / 100,
      discountPercent: line.discountPercent,
      discount: line.discountCents / 100,
      lineTotal: line.totalCents / 100,
    }
  })
  return { ...quote, lines, quantity }
}

export type OrderQuote = Exclude<ReturnType<typeof quoteOrder>, QuoteError>

export function orderSnapshot(customer: z.infer<typeof orderCustomerSchema>, quote: OrderQuote, totals?: {
  totalCents: number; shippingCents: number; taxCents: number
}) {
  const deliveryAddress = typeof customer.address === "string" ? undefined : customer.address
  return {
    customer: { ...customer, address: typeof customer.address === "string" ? customer.address : formatCheckoutAddress(customer.address) },
    items: quote.lines,
    pricing: quote.pricing,
    currency: "USD",
    quantity: quote.quantity,
    productName: quote.lines.map((line) => `${line.quantity}× ${line.name} ${line.format}${line.color ? ` ${line.color}` : ""}`).join(", "),
    totals,
    deliveryAddress,
    deliveryNote: JSON.stringify({
      kind: "basket_order",
      ...(quote.paymentTest && { paymentTest: true }),
      volumeSubtotal: quote.pricing.volumeSubtotal,
      permanentDiscount: quote.pricing.permanentDiscount,
      shipping: (totals?.shippingCents ?? 0) / 100,
      tax: (totals?.taxCents ?? 0) / 100,
      subtotal: (totals?.totalCents ?? quote.pricing.totalCents) / 100,
      deliveryAddress,
      items: quote.lines,
    }),
  }
}

export const manualOrderSchema = orderCustomerSchema.extend({
  address: deliveryAddressSchema,
  expectedAmountCents: z.number().int().positive(),
  items: checkoutItemsSchema,
})

export function purchaseRequestFromSnapshot(order: ReturnType<typeof orderSnapshot>) {
  return {
    product_name: order.productName,
    delivery_area: order.customer.deliveryArea,
    name: order.customer.name,
    email: order.customer.email,
    phone: order.customer.phone,
    address: order.customer.address,
    quantity: order.quantity,
    status: "pending" as const,
    delivery_note: order.deliveryNote,
  }
}
