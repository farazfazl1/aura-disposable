import { manualOrderSchema, orderSnapshot, purchaseRequestFromSnapshot, quoteOrder } from "@/lib/order-quote"
import type { StoreProduct } from "@/lib/storeCatalog"
import type { StoreSettings } from "@/lib/store-settings"

export async function submitManualOrder(request: Request, dependencies: {
  origin: string
  readProducts: () => Promise<StoreProduct[]>
  readSettings: () => Promise<StoreSettings>
  insert: (order: ReturnType<typeof purchaseRequestFromSnapshot>) => Promise<unknown>
}) {
  if (request.headers.get("origin") !== dependencies.origin) {
    return Response.json({ error: "Checkout must start from the Aura store." }, { status: 403 })
  }
  const raw = await request.text()
  if (raw.length > 64_000) return Response.json({ error: "The order is too large." }, { status: 413 })
  let payload: unknown
  try { payload = JSON.parse(raw) } catch {
    return Response.json({ error: "The order could not be read." }, { status: 400 })
  }
  const parsed = manualOrderSchema.safeParse(payload)
  if (!parsed.success) return Response.json({ error: "Check the delivery details and basket." }, { status: 400 })
  const { items, expectedAmountCents, ...customer } = parsed.data
  try {
    const [catalog, settings] = await Promise.all([dependencies.readProducts(), dependencies.readSettings()])
    const quote = quoteOrder(catalog, items, settings)
    if ("error" in quote) return Response.json({ error: quote.error }, { status: 400 })
    if (quote.paymentTest) return Response.json({ error: "Sample orders require card payment." }, { status: 400 })
    if (quote.pricing.totalCents !== expectedAmountCents) {
      return Response.json({ error: "The order total changed. Review your basket and confirm the new amount." }, { status: 409 })
    }
    await dependencies.insert(purchaseRequestFromSnapshot(orderSnapshot(customer, quote)))
    return Response.json({ ok: true }, { status: 201 })
  } catch {
    return Response.json({ error: "Unable to place the order. Try again." }, { status: 503 })
  }
}
