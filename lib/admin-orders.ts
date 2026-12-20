import { z } from "zod"
import { checkoutAddressSchema } from "@/lib/checkout-address"

export const deliveryStatuses = ["pending", "out_for_delivery", "delivered"] as const
export type DeliveryStatus = typeof deliveryStatuses[number]

export type PurchaseRequest = {
  id: string
  product_name: string
  delivery_area: string
  name: string
  email: string
  phone: string
  address: string
  created_at: string
  status: DeliveryStatus | null
  delivery_note: string | null
  quantity: number | null
  paykings_order_id?: string | null
  paykings_transaction_id?: string | null
}

export const purchaseColumns = "id,product_name,delivery_area,name,email,phone,address,created_at,status,delivery_note,quantity,paykings_order_id,paykings_transaction_id"

const basketNoteSchema = z.object({
  kind: z.literal("basket_order"),
  paymentTest: z.boolean().optional(),
  subtotal: z.number().finite(),
  volumeSubtotal: z.number().finite().optional().catch(undefined),
  permanentDiscount: z.number().finite().optional().catch(undefined),
  discountPercent: z.number().finite().optional().catch(undefined),
  shipping: z.number().finite().optional().catch(undefined),
  tax: z.number().finite().optional().catch(undefined),
  deliveryAddress: checkoutAddressSchema.optional().catch(undefined),
  items: z.array(z.object({
    name: z.string(),
    format: z.string(),
    color: z.string().optional().catch(undefined),
    quantity: z.number().finite(),
    lineTotal: z.number().finite(),
    discountPercent: z.number().finite().nullable().optional().catch(undefined),
    discount: z.number().finite().optional().catch(undefined),
    unitPrice: z.number().finite().optional().catch(undefined),
  })),
})

export function parseBasketNote(note: string | null) {
  if (!note) return null
  try {
    const parsed = basketNoteSchema.safeParse(JSON.parse(note))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

export function isPaymentTestOrder(order: PurchaseRequest) {
  return Boolean(order.paykings_transaction_id) && parseBasketNote(order.delivery_note)?.paymentTest === true
}

export function orderTotal(order: PurchaseRequest) {
  const basket = parseBasketNote(order.delivery_note)
  if (basket) return basket.subtotal
  // Single-product requests used a five-unit minimum and $35 per additional unit.
  return 200 + (Math.max(order.quantity ?? 5, 5) - 5) * 35
}

export const orderFilterSchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  status: z.enum(["all", ...deliveryStatuses]).default("all"),
  search: z.string().trim().max(100).default(""),
  payment: z.enum(["all", "paid", "manual"]).default("all"),
})

export type OrderFilter = z.infer<typeof orderFilterSchema>
export const ORDER_PAGE_SIZE = 12

export type OrderPage = { orders: PurchaseRequest[]; total: number }
