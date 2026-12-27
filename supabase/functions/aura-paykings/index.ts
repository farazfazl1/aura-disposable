import { createClient } from "@supabase/supabase-js"
import { auraOrigin } from "@/lib/aura-project"
import { getPayKingsLiveCheckout } from "@/lib/paykings"
import { readPayKingsCheckout, startPayKingsCheckout } from "@/lib/paykings-handler"
import { payKingsLiveOrders } from "@/lib/paykings-live"
import { handlePayKingsPaymentTest } from "@/lib/paykings-payment-test"
import { receivePayKingsWebhook } from "@/lib/paykings-webhook"
import { readSupabaseProducts } from "@/lib/catalog-db"
import { readSupabaseStoreSettings } from "@/lib/store-settings-db"
import { submitManualOrder } from "@/lib/manual-checkout"

declare const Deno: {
  env: { get(name: string): string | undefined }
  serve(handler: (request: Request) => Promise<Response>): void
}

const env = (name: string) => Deno.env.get(name)

function projectDatabase() {
  const url = env("SUPABASE_URL")
  const keys = env("SUPABASE_SECRET_KEYS")
  if (!url || !keys) return null
  const secret: unknown = JSON.parse(keys)?.default
  if (typeof secret !== "string" || !secret.startsWith("sb_secret_")) return null
  return createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } })
}

async function handleRequest(request: Request) {
  const url = new URL(request.url)
  if (url.pathname.endsWith("/aura-paykings/manual-order")) {
    if (request.method !== "POST") return new Response(null, { status: 405 })
    const database = projectDatabase()
    if (!database || getPayKingsLiveCheckout(env, true).mode !== "manual") {
      return Response.json({ error: "Manual checkout is currently unavailable." }, { status: 503 })
    }
    return submitManualOrder(request, {
      origin: auraOrigin,
      readProducts: () => readSupabaseProducts(database),
      readSettings: () => readSupabaseStoreSettings(database),
      insert: async (order) => {
        const { error } = await database.from("purchase_requests").insert(order)
        if (error) throw new Error("Unable to create the order.")
      },
    })
  }
  if (url.pathname.endsWith("/aura-paykings/payment-test")) {
    const database = projectDatabase()
    return handlePayKingsPaymentTest(request, {
      settings: env("PAYKINGS_LIVE_TEST_LINK"),
      checkout: getPayKingsLiveCheckout(env, Boolean(database)),
      apiKey: env("PAYKINGS_LIVE_API_KEY"),
      orders: database ? payKingsLiveOrders(database) : undefined,
    })
  }

  if (url.pathname.endsWith("/aura-paykings/checkout")) {
    const database = projectDatabase()
    const checkout = getPayKingsLiveCheckout(env, Boolean(database))
    const orders = database ? payKingsLiveOrders(database) : undefined

    if (request.method === "GET") {
      if (!orders && url.searchParams.has("attemptId")) {
        return Response.json({ error: "Order status is temporarily unavailable." }, { status: 503 })
      }
      return readPayKingsCheckout(request, checkout, orders?.find)
    }
    if (request.method === "POST") {
      return startPayKingsCheckout(request, {
        checkout,
        orders,
        origin: auraOrigin,
        apiKey: env("PAYKINGS_LIVE_API_KEY"),
        readProducts: () => {
          if (!database) throw new Error("Catalog is unavailable.")
          return readSupabaseProducts(database)
        },
        readSettings: () => {
          if (!database) throw new Error("Store settings are unavailable.")
          return readSupabaseStoreSettings(database)
        },
      })
    }
    return new Response(null, { status: 405, headers: { Allow: "GET, POST" } })
  }

  if (url.pathname.endsWith("/aura-paykings/webhook")) {
    if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } })
    return receivePayKingsWebhook(request, env("PAYKINGS_WEBHOOK_SIGNING_KEY"), async (sale) => {
      const database = projectDatabase()
      if (!database) throw new Error("Payment database is unavailable")
      const { data, error } = await database.rpc("confirm_paykings_purchase", {
        p_order_id: sale.orderId,
        p_transaction_id: sale.transactionId,
        p_amount_cents: sale.amountCents,
        p_currency: sale.currency,
      })
      if (error || (data !== "approved" && data !== "not_found" && data !== "mismatch")) {
        throw new Error("Could not register the PayKings order")
      }
      return data
    })
  }

  return Response.json({ error: "Payment endpoint not found." }, { status: 404 })
}

Deno.serve(async (request) => {
  let response: Response
  try {
    response = await handleRequest(request)
  } catch {
    response = Response.json({ error: "Payment service is temporarily unavailable." }, { status: 503 })
  }
  response.headers.set("Cache-Control", "no-store")
  response.headers.set("X-Aura-Payment-Service", "supabase")
  return response
})
