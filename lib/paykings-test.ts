import { mkdirSync } from "node:fs"
import { join } from "node:path"
import type { PayKingsOrder } from "@/lib/paykings-checkout"
import type { PayKingsOrders } from "@/lib/paykings-handler"

async function openPayKingsTestOrders() {
  const { DatabaseSync } = await import("node:sqlite")
  const directory = join(process.cwd(), ".cache", "paykings")
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const database = new DatabaseSync(join(directory, "orders.sqlite"))
  try {
    database.exec(`
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS orders (
        order_id TEXT PRIMARY KEY,
        attempt_id TEXT NOT NULL UNIQUE,
        fingerprint TEXT NOT NULL,
        amount_cents INTEGER NOT NULL,
        order_details TEXT NOT NULL,
        status TEXT NOT NULL,
        transaction_id TEXT UNIQUE,
        response_code TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) STRICT;
    `)
    return database
  } catch (error) {
    database.close()
    throw error
  }
}

async function withTestOrders<T>(operation: (database: Awaited<ReturnType<typeof openPayKingsTestOrders>>) => T) {
  const database = await openPayKingsTestOrders()
  try {
    return operation(database)
  } finally {
    database.close()
  }
}

export const payKingsTestOrders: PayKingsOrders = {
  find(attemptId) {
    return withTestOrders((database) => {
      const order = database.prepare("SELECT * FROM orders WHERE attempt_id = ?").get(attemptId)
      return (order as PayKingsOrder | undefined) ?? null
    })
  },

  reserve({ order_id, attempt_id, fingerprint, amount_cents, order_details }) {
    return withTestOrders((database) => {
      const { changes } = database.prepare(`
        INSERT INTO orders (order_id, attempt_id, fingerprint, amount_cents, order_details, status)
        VALUES (?, ?, ?, ?, ?, 'processing')
        ON CONFLICT(attempt_id) DO NOTHING
      `).run(order_id, attempt_id, fingerprint, amount_cents, JSON.stringify(order_details))
      if (changes === 0) return null
      return { order_id, fingerprint, amount_cents, status: "processing", transaction_id: null }
    })
  },

  record(order, payment) {
    return withTestOrders((database) => {
      database.prepare(`
        UPDATE orders SET status = ?, transaction_id = ?, response_code = ? WHERE order_id = ?
      `).run(payment.status, payment.transactionId, payment.responseCode, order.order_id)
      return { ...order, status: payment.status, transaction_id: payment.transactionId }
    })
  },
}
