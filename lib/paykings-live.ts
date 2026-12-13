import { createClient } from "@supabase/supabase-js"
import type { PayKingsOrder, PayKingsStatus } from "@/lib/paykings-checkout"
import { getPayKingsLiveDbConfig } from "@/lib/paykings"

const orderColumns = "order_id,fingerprint,amount_cents,status,transaction_id"

export function getPayKingsLiveDatabase() {
  const config = getPayKingsLiveDbConfig()
  if (!config) throw new Error("PayKings database is unavailable")

  return createClient(config.url, config.secret, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

export async function findPayKingsLiveOrder(attemptId: string): Promise<PayKingsOrder | null> {
  const database = getPayKingsLiveDatabase()
  const { data, error } = await database
    .from("paykings_orders")
    .select(orderColumns)
    .eq("attempt_id", attemptId)
    .maybeSingle()
  if (error) throw new Error("Could not read the payment order")

  return data
}

export async function reservePayKingsLiveOrder(order: {
  order_id: string
  attempt_id: string
  fingerprint: string
  amount_cents: number
  order_details: object
}) {
  const database = getPayKingsLiveDatabase()
  const { data, error } = await database
    .from("paykings_orders")
    .upsert({ ...order, currency: "USD" }, { onConflict: "attempt_id", ignoreDuplicates: true })
    .select(orderColumns)
    .maybeSingle()
  if (error) throw new Error("Could not create the payment order")

  return data as PayKingsOrder | null
}

export async function storePayKingsLiveResponse(
  order: PayKingsOrder,
  payment: { status: PayKingsStatus; transactionId: string | null; responseCode: string | null },
) {
  const database = getPayKingsLiveDatabase()
  // A signed live event, or PayKings support, must confirm the result of an uncertain sale.
  const status = payment.status === "approved" ? "processing" : payment.status
  const { data, error } = await database
    .from("paykings_orders")
    .update({ status, transaction_id: payment.transactionId, response_code: payment.responseCode })
    .eq("order_id", order.order_id)
    .eq("status", "processing")
    .select(orderColumns)
    .maybeSingle()
  if (error) throw new Error("Could not record the payment response")
  if (data) return data as PayKingsOrder

  // The webhook may have committed the order while PayKings was answering the sale request.
  const { data: current, error: lookupError } = await database
    .from("paykings_orders")
    .select(orderColumns)
    .eq("order_id", order.order_id)
    .single()
  if (lookupError) throw new Error("Could not read the payment response")

  return current as PayKingsOrder
}
