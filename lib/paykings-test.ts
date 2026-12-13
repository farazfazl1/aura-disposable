import { mkdirSync } from "node:fs"
import { join } from "node:path"

export async function openPayKingsTestOrders() {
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
