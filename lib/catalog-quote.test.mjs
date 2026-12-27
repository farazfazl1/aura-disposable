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
const { firstAvailableVariant, getCheckoutRecommendations, isProductVariantAvailable, resolveVariant } = await import("./storeCatalog.ts")
const { auraSupabasePublicConfig, auraSupabaseUrl, auraSupabasePublishableKey } = await import("./aura-project.ts")
const { initialAdminQuery, adminSessionPath } = await import("./admin-session-query.ts")
const { readSupabaseProducts } = await import("./catalog-db.ts")
const { DEFAULT_MINIMUM_ORDER_QUANTITY } = await import("./store-settings.ts")
const { storeSettingsUpdateSchema } = await import("./store-settings-validation.ts")
aliases.deregister()

const defaultSettings = { minimumOrderQuantity: DEFAULT_MINIMUM_ORDER_QUANTITY }

test("catalog seed preserves existing availability and colors without the retired payment sample", () => {
  const seed = seedProducts()
  assert.equal(seed.length, 8)
  for (const product of seed) assert(productDataSchema.safeParse(productData(product)).success)
  const products = publishedProducts(seed)
  assert.equal(products.length, 8)
  assert(!products.some((product) => product.slug === "sample"))
  assert.match(quoteOrder(products, [{ slug: "sample", format: "sample", quantity: 1 }], defaultSettings).error, /unavailable/)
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
  const combined = quoteOrder(catalog, [{ ...line, quantity: 6 }], defaultSettings)
  const split = quoteOrder(catalog, Array.from({ length: 6 }, () => line), defaultSettings)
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

test("the configured minimum counts items across products independently of dollar totals", () => {
  const seed = seedProducts()
  seed.find((product) => product.slug === "og").priceCents = 1000
  const catalog = publishedProducts(seed)
  const items = [{ slug: "og", format: "1ml", quantity: 2 }, { slug: "laughing-buddha", format: "2ml", colorId: "ivory", quantity: 1 }]
  const quote = quoteOrder(catalog, items, { minimumOrderQuantity: 3 })
  assert.equal(quote.quantity, 3)
  assert.equal(quote.pricing.totalCents, 4200)
  assert.match(quoteOrder(catalog, items, { minimumOrderQuantity: 4 }).error, /Minimum order is 4 items/)
  assert.match(quoteOrder(catalog, items, defaultSettings).error, /Minimum order is 6 items/)
  assert(storeSettingsUpdateSchema.safeParse({ minimumOrderQuantity: 1, revision: 1 }).success)
  for (const minimumOrderQuantity of [0, 2.5, 1001, "6"]) {
    assert(!storeSettingsUpdateSchema.safeParse({ minimumOrderQuantity, revision: 1 }).success)
  }
})

test("disabled color combinations cannot be quoted", () => {
  const seed = seedProducts()
  const buddha = seed.find((product) => product.slug === "laughing-buddha")
  buddha.colors[1].enabledFormats = []
  let quote = quoteOrder(publishedProducts(seed), [{ slug: buddha.slug, format: "2ml", colorId: "ivory", quantity: 6 }], defaultSettings)
  assert.match(quote.error, /unavailable/)
  quote = quoteOrder(publishedProducts(seed), [{ slug: buddha.slug, format: "2ml", colorId: "black", quantity: 6 }], defaultSettings)
  assert.equal(quote.pricing.totalCents, 16380)
})

test("inactive products keep their listing and images while all purchase options are disabled", () => {
  const seed = seedProducts()
  const buddha = seed.find((product) => product.slug === "laughing-buddha")
  const saved = structuredClone(buddha)
  buddha.status = "inactive"
  const catalog = publishedProducts(seed)
  const visible = catalog.find((product) => product.slug === buddha.slug)
  assert.equal(visible.status, "inactive")
  assert.equal(visible.listingImage, saved.listingImage)
  assert.deepEqual(visible.colors.map(color => color.image), saved.colors.map(color => color.image))
  assert(visible.formats.every(format => !format.enabled))
  assert(visible.colors.every(color => color.enabledFormats.length === 0))
  assert.deepEqual(buddha.formats, saved.formats)
  assert.deepEqual(buddha.colors, saved.colors)
  assert.equal(firstAvailableVariant(visible), null)
  assert.equal(resolveVariant({ ...visible, formats: saved.formats, colors: saved.colors }, "2ml", "black"), null)
  assert(!getCheckoutRecommendations([], 20, catalog).some(({ product }) => product.slug === buddha.slug))
  assert.match(quoteOrder(catalog, [{ slug: buddha.slug, format: "2ml", colorId: "black", quantity: 6 }], defaultSettings).error, /unavailable/)
  buddha.status = "active"
  const restored = publishedProducts(seed).find((product) => product.slug === buddha.slug)
  assert(isProductVariantAvailable(restored, "2ml", "black"))
  assert(isProductVariantAvailable(restored, "2ml", "ivory"))
})

test("drafts and archived products remain outside the public catalog", () => {
  const seed = seedProducts()
  const product = seed[0]
  for (const status of ["draft", "archived"]) {
    product.status = status
    const catalog = publishedProducts(seed)
    assert(!catalog.some((entry) => entry.slug === product.slug))
    assert.match(quoteOrder(catalog, [{ slug: product.slug, format: "2ml", quantity: 6 }], defaultSettings).error, /unavailable/)
  }
  assert.equal(seed.length, 8)
  assert.equal(product.name, "Sweet Island")
})

test("the checkout reader continues to query only active catalog rows", async () => {
  const rows = seedProducts().slice(0, 3).map((product, index) => {
    const { id, slug, revision, createdAt, updatedAt, status, ...body } = product
    return { id, slug, revision, created_at: createdAt, updated_at: updatedAt, status: ["active", "inactive", "archived"][index], body }
  })
  const database = {
    from(table) {
      assert.equal(table, "aura_catalog_products")
      let statuses = []
      return {
        select() { return this }, order() { return this }, range() { return this },
        eq(field, value) { assert.equal(field, "status"); statuses = [value]; return this },
        in(field, values) { assert.equal(field, "status"); statuses = values; return this },
        then(resolve) { resolve({ data: rows.filter((row) => statuses.includes(row.status)), error: null }) },
      }
    },
  }
  assert.deepEqual((await readSupabaseProducts(database)).map((product) => product.slug), ["sweet-island"])
  assert.deepEqual((await readSupabaseProducts(database, "storefront")).map((product) => product.slug), ["sweet-island", "blue-dream"])
})

test("saved line amounts remain unchanged when product prices change", () => {
  const seed = seedProducts()
  const quote = quoteOrder(publishedProducts(seed), [{ slug: "og", format: "1ml", quantity: 6 }], defaultSettings)
  const snapshot = orderSnapshot({ name: "Test", email: "test@example.invalid", phone: "7145550100", address: "Demo", deliveryArea: "orange-county" }, quote)
  seed.find((product) => product.slug === "og").priceCents = 6000
  assert.equal(JSON.parse(snapshot.deliveryNote).subtotal, 163.8)
  assert.equal(JSON.parse(snapshot.deliveryNote).items[0].lineTotal, 163.8)
  assert.equal(quoteOrder(publishedProducts(seed), [{ slug: "og", format: "1ml", quantity: 6 }], defaultSettings).pricing.totalCents, 24570)
})

test("an incomplete product can be drafted but cannot be made active", () => {
  const draft = { ...newProductData(), name: "Draft" }
  assert(productDataSchema.safeParse(draft).success)
  assert(!productDataSchema.safeParse({ ...draft, status: "active" }).success)
  assert(!productDataSchema.safeParse({ ...draft, status: "inactive" }).success)
  assert(productDataSchema.safeParse({ ...draft, status: "archived" }).success)
})

test("the first authenticated request loads only the current admin view", () => {
  assert.equal(initialAdminQuery("/admin-aura", ""), "/overview")
  assert.equal(initialAdminQuery("/admin-aura/products", "?status=inactive"), "/products")
  assert.equal(initialAdminQuery("/admin-aura/orders", "?status=pending"), "/orders?page=1&status=pending&payment=all&search=")
  assert.equal(initialAdminQuery("/admin-aura/orders", "?status=invalid"), "/orders?page=1&status=all&payment=all&search=")
  assert.equal(initialAdminQuery("/admin-aura/media", ""), "/media")
  assert.equal(initialAdminQuery("/admin-aura/settings", ""), "/settings")
  const id = "00000000-0000-4000-8000-000000000008"
  assert.equal(initialAdminQuery(`/admin-aura/products/${id}`, ""), `/products/${id}`)
  assert.equal(adminSessionPath("/admin-aura/products/new", ""), "/session")
  assert.equal(new URLSearchParams(adminSessionPath("/admin-aura/orders", "?status=pending").split("?")[1]).get("initial"), "/orders?page=1&status=pending&payment=all&search=")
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
