import assert from "node:assert/strict"
import test from "node:test"
import { registerHooks } from "node:module"

const aliases = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/lib/")) {
      return nextResolve(new URL(`./${specifier.slice("@/lib/".length)}.ts`, import.meta.url).href, context)
    }
    return nextResolve(specifier, context)
  },
})
const { seedProducts, publishedProducts, productDataSchema, productData, newProductData } = await import("./catalog-model.ts")
const { calculateBasketPricing } = await import("./pricing.ts")
const { orderSnapshot, quoteOrder } = await import("./order-quote.ts")
const { orderTotal, parseBasketNote, isPaymentTestOrder } = await import("./admin-orders.ts")
const { isProductVariantAvailable, resolveVariant } = await import("./storeCatalog.ts")
const { auraSupabasePublicConfig, auraSupabaseUrl, auraSupabasePublishableKey } = await import("./aura-project.ts")
aliases.deregister()

test("catalog seed preserves existing availability, colors, and payment sample", () => {
  const seed = seedProducts()
  assert.equal(seed.length, 8)
  for (const product of seed) assert(productDataSchema.safeParse(productData(product)).success)
  const products = publishedProducts(seed)
  assert.equal(products.length, 9)
  assert.equal(products[0].slug, "sample")
  const og = products.find((product) => product.slug === "og")
  assert.equal(isProductVariantAvailable(og, "1ml"), true)
  assert.equal(isProductVariantAvailable(og, "2ml"), false)
  const buddha = products.find((product) => product.slug === "laughing-buddha")
  assert.equal(isProductVariantAvailable(buddha, "2ml", "black"), true)
  assert.equal(isProductVariantAvailable(buddha, "2ml", "ivory"), true)
  assert.equal(isProductVariantAvailable(buddha, "1ml", "black"), false)
  assert.equal(resolveVariant(buddha, "2ml", "missing"), null)
})

test("volume pricing and product-specific discounts produce exact totals", () => {
  assert.equal(calculateBasketPricing([{ slug: "og", priceCents: 4005, quantity: 1 }]).pricing.totalCents, 2803)
  assert.equal(calculateBasketPricing([{ slug: "og", quantity: 5 }]).pricing.totalCents, 13650)
  assert.equal(calculateBasketPricing([{ slug: "og", quantity: 6 }]).pricing.totalCents, 16380)
  assert.equal(calculateBasketPricing([{ slug: "og", quantity: 1, discountPercent: 0 }]).pricing.totalCents, 4000)
  assert.equal(calculateBasketPricing([{ slug: "sample", quantity: 1, discountPercent: 100 }]).pricing.totalCents, 100)
  const quote = calculateBasketPricing([
    { slug: "og", quantity: 4, priceCents: 4000, discountPercent: null },
    { slug: "laughing-buddha", quantity: 2, priceCents: 5000, discountPercent: 10 },
  ])
  assert.equal(quote.pricing.totalCents, 19695)
  assert.deepEqual(quote.lines.map((line) => line.totalCents), [10920, 8775])
})

test("a product's price is unchanged when its units are split into multiple lines", () => {
  const seed = seedProducts()
  seed.find((product) => product.slug === "og").priceCents = 4003
  const catalog = publishedProducts(seed)
  const line = { slug: "og", format: "1ml", quantity: 1 }
  const combined = quoteOrder(catalog, [{ ...line, quantity: 6 }])
  const split = quoteOrder(catalog, Array.from({ length: 6 }, () => line))
  assert.equal(combined.pricing.totalCents, 16393)
  assert.equal(split.pricing.totalCents, combined.pricing.totalCents)
  assert.equal(split.pricing.permanentDiscount, combined.pricing.permanentDiscount)
})

test("Supabase public configuration preserves the existing URL and key pair", () => {
  const defaults = { url: auraSupabaseUrl, key: auraSupabasePublishableKey }
  assert.deepEqual(auraSupabasePublicConfig(), defaults)
  assert.deepEqual(auraSupabasePublicConfig("https://example.invalid"), defaults)
  assert.deepEqual(auraSupabasePublicConfig(undefined, "preview-key"), defaults)
  assert.deepEqual(auraSupabasePublicConfig("http://127.0.0.1:54321", "preview-key"), {
    url: "http://127.0.0.1:54321", key: "preview-key",
  })
})

test("drafts and disabled color combinations cannot be quoted", () => {
  const seed = seedProducts()
  const buddha = seed.find((product) => product.slug === "laughing-buddha")
  buddha.colors[1].enabledFormats = []
  let quote = quoteOrder(publishedProducts(seed), [{ slug: buddha.slug, format: "2ml", colorId: "ivory", quantity: 6 }])
  assert.match(quote.error, /unavailable/)
  quote = quoteOrder(publishedProducts(seed), [{ slug: buddha.slug, format: "2ml", colorId: "black", quantity: 6 }])
  assert.equal(quote.pricing.totalCents, 16380)
  buddha.status = "inactive"
  assert.equal(publishedProducts(seed).some((product) => product.slug === buddha.slug), false)
  assert.match(quoteOrder(publishedProducts(seed), [{ slug: buddha.slug, format: "2ml", colorId: "black", quantity: 6 }]).error, /unavailable/)
})

test("saved line amounts remain unchanged when product prices change", () => {
  const seed = seedProducts()
  const quote = quoteOrder(publishedProducts(seed), [{ slug: "og", format: "1ml", quantity: 6 }])
  const snapshot = orderSnapshot({ name: "Test", email: "test@example.invalid", phone: "7145550100", address: "Demo", deliveryArea: "orange-county" }, quote)
  seed.find((product) => product.slug === "og").priceCents = 6000
  assert.equal(JSON.parse(snapshot.deliveryNote).subtotal, 163.8)
  assert.equal(JSON.parse(snapshot.deliveryNote).items[0].lineTotal, 163.8)
  assert.equal(quoteOrder(publishedProducts(seed), [{ slug: "og", format: "1ml", quantity: 6 }]).pricing.totalCents, 24570)
})

test("an incomplete product can be drafted but cannot be made active", () => {
  const draft = { ...newProductData(), name: "Draft" }
  assert(productDataSchema.safeParse(draft).success)
  assert(!productDataSchema.safeParse({ ...draft, status: "active" }).success)
})

test("the order admin retains the original total for single-product requests", () => {
  const oldRequest = { quantity: null, delivery_note: "Call before delivery." }
  assert.equal(orderTotal(oldRequest), 200)
  assert.equal(orderTotal({ ...oldRequest, quantity: 7 }), 270)
  assert.equal(orderTotal({ ...oldRequest, quantity: 4 }), 200)
})

test("historical basket details retain the saved total, discount, variant, and address", () => {
  const deliveryAddress = { street: "100 Demo Avenue", city: "Irvine", state: "CA", zipCode: "92618" }
  const note = JSON.stringify({
    kind: "basket_order", subtotal: 172.8, volumeSubtotal: 234, permanentDiscount: 70.2,
    discountPercent: 30, shipping: 9, tax: 0, deliveryAddress,
    items: [{ name: "Laughing Buddha", format: "2ml", color: "Ivory", quantity: 6, lineTotal: 234 }],
  })
  const parsed = parseBasketNote(note)
  assert.equal(orderTotal({ delivery_note: note, quantity: 6 }), 172.8)
  assert.deepEqual(parsed.deliveryAddress, deliveryAddress)
  assert.equal(parsed.discountPercent, 30)
  assert.equal(parsed.items[0].color, "Ivory")
  assert.equal(parsed.items[0].lineTotal, 234)
})

test("the order admin identifies a payment verification only from a paid test order", () => {
  const note = JSON.stringify({
    kind: "basket_order", paymentTest: true, subtotal: 1,
    items: [{ name: "Sample", format: "Card payment", quantity: 1, lineTotal: 1 }],
  })
  assert.equal(isPaymentTestOrder({ delivery_note: note, paykings_transaction_id: "demo-transaction" }), true)
  assert.equal(isPaymentTestOrder({ delivery_note: note, paykings_transaction_id: null }), false)
  assert.equal(isPaymentTestOrder({ delivery_note: "Other order", paykings_transaction_id: "demo-transaction" }), false)
  assert.equal(orderTotal({ delivery_note: note, quantity: 1 }), 1)
})
