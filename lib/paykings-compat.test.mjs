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
const { startPayKingsCheckout, readPayKingsCheckout } = await import("./paykings-handler.ts")
const { seedProducts, publishedProducts } = await import("./catalog-model.ts")
const { noCheckoutCharges } = await import("./paykings-checkout.ts")
const { forwardPayKingsRequest } = await import("./paykings-edge-proxy.ts")
const { auraOrigin, auraSupabaseUrl } = await import("./aura-project.ts")
const { DEFAULT_MINIMUM_ORDER_QUANTITY } = await import("./store-settings.ts")
const { submitManualOrder } = await import("./manual-checkout.ts")
aliases.deregister()

const origin = "https://checkout.example.invalid"
const attemptId = "00000000-0000-4000-8000-000000000001"
const checkout = { mode: "live", tokenizationKey: "fixture-tokenization-key", charges: noCheckoutCharges, billingZipRequired: false }
const customer = {
  name: "Fixture customer", email: "customer@example.invalid", phone: "7145550100", deliveryArea: "orange-county",
  address: { street: "100 Fixture Avenue", city: "Irvine", state: "CA", zipCode: "92618" },
}

function checkoutRequest(overrides = {}) {
  return new Request(`${origin}/api/checkout/paykings`, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({
      ...customer, attemptId, paymentToken: "fixture-payment-token", expectedAmountCents: 16380,
      items: [{ slug: "laughing-buddha", format: "2ml", color: "Ivory", quantity: 6 }],
      ...overrides,
    }),
  })
}

function existingOrder(status) {
  return { order_id: "old-order", fingerprint: "fingerprint-from-the-previous-release", amount_cents: 17280, status, transaction_id: null }
}

function options(orders, readProducts = async () => publishedProducts(seedProducts())) {
  return { checkout, apiKey: "fixture-api-key", origin, orders, readProducts, readSettings: async () => ({ minimumOrderQuantity: DEFAULT_MINIMUM_ORDER_QUANTITY }) }
}

test("all historical attempt statuses survive a changed catalog and fingerprint", async (t) => {
  const providerCalls = t.mock.method(globalThis, "fetch", async () => { throw new Error("Unexpected payment request") })
  for (const status of ["approved", "processing", "unknown", "declined", "failed"]) {
    const prior = existingOrder(status)
    const orders = {
      find: async (id) => { assert.equal(id, attemptId); return prior },
      reserve: async () => assert.fail("Existing orders must never be reserved again"),
      record: async () => assert.fail("Existing orders must never be charged again"),
    }
    const request = checkoutRequest({ items: [{ slug: "removed-product", format: "2ml", quantity: 6 }] })
    const response = await startPayKingsCheckout(request, { ...options(orders, async () => assert.fail("Catalog should not be read")), readSettings: async () => assert.fail("Settings should not be read") })
    const statusCode = status === "processing" || status === "unknown" ? 202 : 200
    assert.equal(response.status, statusCode)
    const expected = { orderId: prior.order_id, amountCents: prior.amount_cents, status }
    assert.deepEqual(await response.json(), expected)
    const lookup = await readPayKingsCheckout(new Request(`${origin}/api/checkout/paykings?attemptId=${attemptId}`), checkout, orders.find)
    assert.deepEqual(await lookup.json(), expected)
  }
  assert.equal(providerCalls.mock.callCount(), 0)
})

test("an existing payment can be recovered while new payments are unavailable", async () => {
  const prior = existingOrder("approved")
  const orders = { find: async () => prior, reserve: async () => assert.fail(), record: async () => assert.fail() }
  const response = await startPayKingsCheckout(checkoutRequest(), {
    ...options(orders, async () => assert.fail()), checkout: { mode: "unavailable" }, apiKey: undefined,
  })
  assert.equal(response.status, 200)
  assert.equal((await response.json()).amountCents, prior.amount_cents)
})

test("both checkout paths use current minimum settings and reject new orders before any payment", async (t) => {
  const providerCalls = t.mock.method(globalThis, "fetch", async () => { throw new Error("Unexpected payment request") })
  const orders = { find: async () => null, reserve: async () => assert.fail("No reservation expected"), record: async () => assert.fail() }
  const items = [{ slug: "og", format: "1ml", quantity: 2 }]
  const readProducts = async () => publishedProducts(seedProducts())
  let minimumOrderQuantity = 3
  const readSettings = async () => ({ minimumOrderQuantity })
  const rejected = await startPayKingsCheckout(checkoutRequest({ items, expectedAmountCents: 1 }), { ...options(orders, readProducts), readSettings })
  assert.equal(rejected.status, 400)
  assert.match((await rejected.json()).error, /Minimum order is 3 items/)

  let order = null
  const submit = () => submitManualOrder(new Request(`${origin}/api/checkout/manual`, {
    method: "POST", headers: { Origin: origin }, body: JSON.stringify({ ...customer, items, expectedAmountCents: 5600 }),
  }), { origin, readProducts, readSettings, insert: async (snapshot) => { order = snapshot } })
  assert.equal((await submit()).status, 400)
  assert.equal(order, null)

  minimumOrderQuantity = 2
  const staleAmount = await startPayKingsCheckout(checkoutRequest({ items, expectedAmountCents: 1 }), { ...options(orders, readProducts), readSettings })
  assert.equal(staleAmount.status, 400)
  assert.match((await staleAmount.json()).error, /total changed/)
  assert.equal((await submit()).status, 201)
  assert.equal(order.quantity, 2)
  assert.equal(JSON.parse(order.delivery_note).subtotal, 56)

  const unavailable = await startPayKingsCheckout(checkoutRequest({ items }), {
    ...options(orders, readProducts), readSettings: async () => { throw new Error("Settings unavailable") },
  })
  assert.equal(unavailable.status, 503)
  assert.equal(providerCalls.mock.callCount(), 0)
})

test("the site refuses new sample purchases and preserves existing attempts while the Edge catalog is updated", async (t) => {
  let existing = false
  const edge = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url.origin, auraSupabaseUrl)
    assert.equal(url.pathname, "/functions/v1/aura-paykings/checkout")
    assert.equal(url.searchParams.get("attemptId"), attemptId)
    assert.equal(init.method, "GET")
    assert.equal(init.body, undefined)
    return new Response(JSON.stringify(existing ? { orderId: "previous-sample", amountCents: 100, status: "approved" } : { error: "Order was not found." }), {
      status: existing ? 200 : 404, headers: { "x-aura-payment-service": "supabase" },
    })
  })
  const request = () => new Request(`${auraOrigin}/api/checkout/paykings`, {
    method: "POST", headers: { Origin: auraOrigin }, body: JSON.stringify({
      ...customer, attemptId, paymentToken: "fixture-payment-token", expectedAmountCents: 100,
      items: [{ slug: " SAMPLE ", format: "sample", quantity: 1 }],
    }),
  })
  const retired = await forwardPayKingsRequest(request(), "checkout")
  assert.equal(retired.status, 400)
  assert.match((await retired.json()).error, /no longer available/)
  existing = true
  const recovered = await forwardPayKingsRequest(request(), "checkout")
  assert.equal(recovered.status, 200)
  assert.deepEqual(await recovered.json(), { orderId: "previous-sample", amountCents: 100, status: "approved" })
  const manual = await forwardPayKingsRequest(request(), "manual-order")
  assert.equal(manual.status, 400)
  assert.equal(edge.mock.callCount(), 2)
})

test("a concurrent reservation returns the first order even if its fingerprint differs", async (t) => {
  const providerCalls = t.mock.method(globalThis, "fetch", async () => { throw new Error("Unexpected payment request") })
  const prior = existingOrder("processing")
  let lookups = 0
  const orders = {
    find: async () => ++lookups === 1 ? null : prior,
    reserve: async () => null,
    record: async () => assert.fail(),
  }
  const response = await startPayKingsCheckout(checkoutRequest(), options(orders))
  assert.equal(response.status, 202)
  assert.deepEqual(await response.json(), { orderId: prior.order_id, amountCents: prior.amount_cents, status: prior.status })
  assert.equal(providerCalls.mock.callCount(), 0)
})

test("an unavailable payment ledger or unconfirmed reservation cannot start a second charge", async (t) => {
  const providerCalls = t.mock.method(globalThis, "fetch", async () => { throw new Error("Unexpected payment request") })
  const orders = { find: async () => null, reserve: async () => null, record: async () => assert.fail() }
  const conflict = await startPayKingsCheckout(checkoutRequest(), options(orders))
  assert.equal(conflict.status, 503)
  const failedLookup = await startPayKingsCheckout(checkoutRequest(), options({
    ...orders, find: async () => { throw new Error("Database unavailable") }, reserve: async () => assert.fail(),
  }))
  assert.equal(failedLookup.status, 503)
  assert.equal(providerCalls.mock.callCount(), 0)
})

test("order amounts outside the payment ledger range are rejected before reservation", async () => {
  const catalog = seedProducts()
  const product = catalog.find((entry) => entry.slug === "og")
  product.priceCents = 10_000_000
  product.discountPercent = 0
  const orders = { find: async () => null, reserve: async () => assert.fail(), record: async () => assert.fail() }
  const response = await startPayKingsCheckout(checkoutRequest({
    items: [{ slug: "og", format: "1ml", quantity: 1000 }], expectedAmountCents: 7_500_000_000,
  }), options(orders, async () => publishedProducts(catalog)))
  assert.equal(response.status, 400)
  assert.match((await response.json()).error, /amount is too large/)
})

test("a stale total is rejected and an unchanged legacy basket submits its exact amount once", async (t) => {
  let reservation = null
  const provider = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(new URL(url).hostname, "paykings.transactiongateway.com")
    assert.equal(init.body.get("amount"), "163.80")
    assert.equal(init.body.get("payment_token"), "fixture-payment-token")
    return new Response(new URLSearchParams({ response: "1", response_code: "100", orderid: init.body.get("orderid"), transactionid: "12345" }))
  })
  const orders = {
    find: async () => reservation,
    reserve: async (order) => {
      if (reservation) return null
      assert.equal(order.amount_cents, 16380)
      assert.equal(order.order_details.items[0].color, "Ivory")
      reservation = { ...order, status: "processing", transaction_id: null }
      return reservation
    },
    record: async (order, payment) => {
      assert.equal(payment.status, "approved")
      reservation = { ...order, status: "processing", transaction_id: payment.transactionId }
      return reservation
    },
  }
  const changedCatalog = seedProducts()
  changedCatalog.find((product) => product.slug === "laughing-buddha").priceCents = 5000
  const stale = await startPayKingsCheckout(checkoutRequest(), options(orders, async () => publishedProducts(changedCatalog)))
  assert.equal(stale.status, 400)
  assert.equal(reservation, null)
  assert.equal(provider.mock.callCount(), 0)

  const [first, retry] = await Promise.all([
    startPayKingsCheckout(checkoutRequest(), options(orders)),
    startPayKingsCheckout(checkoutRequest(), options(orders)),
  ])
  for (const response of [first, retry]) {
    assert.equal(response.status, 202)
    assert.equal((await response.json()).amountCents, 16380)
  }
  assert.equal(provider.mock.callCount(), 1)
})
