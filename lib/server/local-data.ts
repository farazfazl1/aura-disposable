import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { randomUUID } from "node:crypto"
import { type MediaAsset, type ProductData, type ProductRecord, seedProducts, slugForName } from "@/lib/catalog-model"
import { type DeliveryStatus, type OrderFilter, type PurchaseRequest, ORDER_PAGE_SIZE, isPaymentTestOrder } from "@/lib/admin-orders"
import { AdminError } from "@/lib/server/admin-auth"
import type { purchaseRequestFromSnapshot } from "@/lib/order-quote"
import { DEFAULT_MINIMUM_ORDER_QUANTITY, type StoreSettingsUpdate } from "@/lib/store-settings"
import { storeSettingsRecordSchema } from "@/lib/store-settings-validation"

function demoOrders(): PurchaseRequest[] {
  const now = Date.now()
  return [
    { name: "Alex Morgan", product: "Laughing Buddha", variant: "2ml", color: "Black", quantity: 6, unit: 39, status: "pending", paid: true },
    { name: "Jordan Lee", product: "OG", variant: "1ml", color: undefined, quantity: 8, unit: 39, status: "pending", paid: false },
    { name: "Casey Reed", product: "Jealousy", variant: "2ml", color: undefined, quantity: 10, unit: 38, status: "out_for_delivery", paid: false },
    { name: "Taylor Cruz", product: "Blue Dream", variant: "2ml", color: undefined, quantity: 6, unit: 39, status: "delivered", paid: true },
  ].map((order, index) => {
    const volumeSubtotal = order.unit * order.quantity
    const permanentDiscount = Math.round(volumeSubtotal * 30) / 100
    return {
      id: `demo-${104 - index}`,
      product_name: `${order.quantity}× ${order.product} ${order.variant}${order.color ? ` ${order.color}` : ""}`,
      delivery_area: "orange-county", name: order.name,
      email: `demo${index + 1}@example.invalid`, phone: "(714) 555-0100",
      address: "Demo address, Irvine, CA 92618",
      created_at: new Date(now - (index + 1) * 55 * 60 * 1000).toISOString(),
      status: order.status as DeliveryStatus,
      quantity: order.quantity,
      paykings_order_id: order.paid ? `DEMO-${104 - index}` : null,
      paykings_transaction_id: order.paid ? `demo-transaction-${104 - index}` : null,
      delivery_note: JSON.stringify({
        kind: "basket_order", subtotal: volumeSubtotal - permanentDiscount, volumeSubtotal, permanentDiscount,
        discountPercent: 30,
        items: [{ name: order.product, format: order.variant, color: order.color, quantity: order.quantity, lineTotal: volumeSubtotal }],
      }),
    }
  })
}

function demoOrderFormats(): PurchaseRequest[] {
  const now = Date.now()
  const deliveryAddress = { street: "100 Demo Avenue", city: "Irvine", state: "CA", zipCode: "92618" }
  const contact = {
    phone: "(714) 555-0101", address: "100 Demo Avenue, Irvine, CA 92618",
    status: "pending" as const, delivery_area: "orange-county",
    paykings_order_id: null, paykings_transaction_id: null,
  }
  return [
    {
      ...contact, id: "demo-legacy-request", name: "Demo legacy request", email: "legacy@example.invalid",
      product_name: "OG", quantity: 7, created_at: new Date(now - 20 * 60_000).toISOString(),
      delivery_note: "Please call before delivery.",
    },
    {
      ...contact, id: "demo-delivery-address", name: "Demo basket delivery", email: "delivery@example.invalid",
      product_name: "6× Laughing Buddha 2ml Ivory", quantity: 6, created_at: new Date(now - 40 * 60_000).toISOString(),
      delivery_note: JSON.stringify({
        kind: "basket_order", subtotal: 163.8, volumeSubtotal: 234, permanentDiscount: 70.2,
        discountPercent: 30, shipping: 0, tax: 0, deliveryAddress,
        items: [{ name: "Laughing Buddha", format: "2ml", color: "Ivory", quantity: 6, lineTotal: 234 }],
      }),
    },
    {
      ...contact, id: "demo-payment-test", name: "Demo payment test", email: "payment-test@example.invalid",
      phone: "", delivery_area: "Payment verification", product_name: "Sample", quantity: 1,
      created_at: new Date(now - 60 * 60_000).toISOString(),
      paykings_order_id: "DEMO-TEST-ORDER", paykings_transaction_id: "demo-test-transaction",
      delivery_note: JSON.stringify({
        kind: "basket_order", paymentTest: true, subtotal: 1,
        items: [{ name: "Sample", format: "Card payment", quantity: 1, lineTotal: 1 }],
      }),
    },
  ]
}

async function openPreviewDatabase() {
  const { DatabaseSync } = await import("node:sqlite")
  const directory = join(process.cwd(), ".cache", "aura-admin-preview")
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const database = new DatabaseSync(join(directory, "preview.sqlite"))
  try {
    database.exec(`
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, status TEXT NOT NULL,
        revision INTEGER NOT NULL, created_at TEXT NOT NULL, record TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS catalog_audit (
        id INTEGER PRIMARY KEY, product_id TEXT NOT NULL, changed_at TEXT NOT NULL,
        actor TEXT NOT NULL, before_record TEXT, after_record TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS media (key TEXT PRIMARY KEY, record TEXT NOT NULL, bytes BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, record TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS store_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1), minimum_order_quantity INTEGER NOT NULL CHECK (minimum_order_quantity BETWEEN 1 AND 1000),
        revision INTEGER NOT NULL, updated_at TEXT NOT NULL
      );
    `)
    if (!database.prepare("SELECT id FROM store_settings WHERE id=1").get()) {
      database.prepare("INSERT OR IGNORE INTO store_settings VALUES (1, ?, 1, ?)").run(DEFAULT_MINIMUM_ORDER_QUANTITY, new Date().toISOString())
    }
    const hasSeed = (key: string) => Boolean(database.prepare("SELECT value FROM metadata WHERE key=?").get(key))
    if (!hasSeed("seeded") || !hasSeed("order_formats_seeded")) {
      database.exec("BEGIN IMMEDIATE")
      try {
        if (!hasSeed("seeded")) {
          const insertProduct = database.prepare("INSERT INTO products VALUES (?, ?, ?, ?, ?, ?)")
          for (const product of seedProducts()) {
            insertProduct.run(product.id, product.slug, product.status, product.revision, product.createdAt, JSON.stringify(product))
          }
          const insertOrder = database.prepare("INSERT INTO orders VALUES (?, ?, ?)")
          for (const order of demoOrders()) insertOrder.run(order.id, order.created_at, JSON.stringify(order))
          database.prepare("INSERT INTO metadata VALUES ('seeded', '1')").run()
        }
        if (!hasSeed("order_formats_seeded")) {
          const insertOrder = database.prepare("INSERT OR IGNORE INTO orders VALUES (?, ?, ?)")
          for (const order of demoOrderFormats()) insertOrder.run(order.id, order.created_at, JSON.stringify(order))
          database.prepare("INSERT INTO metadata VALUES ('order_formats_seeded', '1')").run()
        }
        database.exec("COMMIT")
      } catch (error) {
        database.exec("ROLLBACK")
        throw error
      }
    }
    return database
  } catch (error) {
    database.close()
    throw error
  }
}

async function withDatabase<T>(operation: (database: Awaited<ReturnType<typeof openPreviewDatabase>>) => T) {
  const database = await openPreviewDatabase()
  try { return operation(database) } finally { database.close() }
}

function records<T>(rows: unknown[]) {
  return rows.map((row) => JSON.parse(String((row as { record: string }).record)) as T)
}

const localSettingsColumns = "minimum_order_quantity AS minimumOrderQuantity, revision, updated_at AS updatedAt"

export async function localStoreSettings() {
  return withDatabase((database) => storeSettingsRecordSchema.parse(database.prepare(
    `SELECT ${localSettingsColumns} FROM store_settings WHERE id=1`,
  ).get()))
}

export async function saveLocalStoreSettings(settings: StoreSettingsUpdate) {
  return withDatabase((database) => {
    const row = database.prepare(`UPDATE store_settings SET minimum_order_quantity=?, revision=revision+1, updated_at=?
      WHERE id=1 AND revision=? RETURNING ${localSettingsColumns}`)
      .get(settings.minimumOrderQuantity, new Date().toISOString(), settings.revision)
    return row ? storeSettingsRecordSchema.parse(row) : null
  })
}

export async function localProducts(publicOnly = false) {
  return withDatabase((database) => records<ProductRecord>(database.prepare(
    `SELECT record FROM products ${publicOnly ? "WHERE status IN ('active', 'inactive')" : ""} ORDER BY created_at, id`,
  ).all()))
}

export async function localProduct(id: string) {
  return withDatabase((database) => records<ProductRecord>(database.prepare("SELECT record FROM products WHERE id=?").all(id))[0] ?? null)
}

export async function saveLocalProduct(data: ProductData, actor: string, existing?: { id: string; revision: number }) {
  return withDatabase((database) => {
    database.exec("BEGIN IMMEDIATE")
    try {
      const now = new Date().toISOString()
      const previous = existing
        ? records<ProductRecord>(database.prepare("SELECT record FROM products WHERE id=?").all(existing.id))[0] : undefined
      if (existing && (!previous || previous.revision !== existing.revision)) {
        throw new AdminError("This product has changed. Reload it before saving again.", 409)
      }
      let slug = previous?.slug ?? slugForName(data.name)
      if (!previous) {
        const base = slug
        let suffix = 2
        while (slug === "sample" || database.prepare("SELECT id FROM products WHERE slug=?").get(slug)) slug = `${base}-${suffix++}`
      }
      const saved: ProductRecord = {
        ...data, id: previous?.id ?? randomUUID(), slug, revision: (previous?.revision ?? 0) + 1,
        createdAt: previous?.createdAt ?? now, updatedAt: now,
      }
      database.prepare(`
        INSERT INTO products VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET status=excluded.status,revision=excluded.revision,record=excluded.record
      `).run(saved.id, saved.slug, saved.status, saved.revision, saved.createdAt, JSON.stringify(saved))
      database.prepare("INSERT INTO catalog_audit(product_id,changed_at,actor,before_record,after_record) VALUES (?,?,?,?,?)")
        .run(saved.id, now, actor, previous ? JSON.stringify(previous) : null, JSON.stringify(saved))
      database.exec("COMMIT")
      return saved
    } catch (error) {
      database.exec("ROLLBACK")
      throw error
    }
  })
}

export async function localMedia() {
  return withDatabase((database) => records<MediaAsset>(database.prepare("SELECT record FROM media").all()))
}

export async function putLocalMedia(asset: MediaAsset, bytes: Uint8Array) {
  return withDatabase((database) => {
    database.prepare("INSERT INTO media VALUES (?,?,?)").run(asset.key, JSON.stringify(asset), bytes)
    return asset
  })
}

export async function getLocalMedia(key: string) {
  return withDatabase((database) => {
    const row = database.prepare("SELECT record,bytes FROM media WHERE key=?").get(key) as { record: string; bytes: Uint8Array } | undefined
    return row ? { asset: JSON.parse(row.record) as MediaAsset, bytes: row.bytes } : null
  })
}

export async function localOrders(filter: OrderFilter) {
  return withDatabase((database) => {
    const all = records<PurchaseRequest>(database.prepare("SELECT record FROM orders ORDER BY created_at DESC").all())
    const search = filter.search.toLowerCase()
    const matching = all.filter((order) => {
      if (filter.status !== "all" && (isPaymentTestOrder(order) || (order.status ?? "pending") !== filter.status)) return false
      if (filter.payment === "paid" && !order.paykings_transaction_id) return false
      if (filter.payment === "manual" && order.paykings_transaction_id) return false
      return !search || [order.id, order.name, order.email, order.phone, order.product_name, order.paykings_order_id, order.paykings_transaction_id]
        .some((value) => value?.toLowerCase().includes(search))
    })
    const start = (filter.page - 1) * ORDER_PAGE_SIZE
    return { orders: matching.slice(start, start + ORDER_PAGE_SIZE), total: matching.length }
  })
}

export async function localOverview() {
  return withDatabase((database) => {
    const orders = records<PurchaseRequest>(database.prepare("SELECT record FROM orders ORDER BY created_at DESC").all())
    return {
      pending: orders.filter((order) => (order.status ?? "pending") === "pending" && !isPaymentTestOrder(order)).length,
      recent: orders.slice(0, 5),
      initialOrders: { orders: orders.slice(0, ORDER_PAGE_SIZE), total: orders.length },
    }
  })
}

export async function insertLocalOrder(data: ReturnType<typeof purchaseRequestFromSnapshot>) {
  return withDatabase((database) => {
    const order: PurchaseRequest = {
      ...data, id: randomUUID(), created_at: new Date().toISOString(),
      paykings_order_id: null, paykings_transaction_id: null,
    }
    database.prepare("INSERT INTO orders VALUES (?,?,?)").run(order.id, order.created_at, JSON.stringify(order))
    return order
  })
}

export async function changeLocalOrder(id: string, action: DeliveryStatus | "remove") {
  return withDatabase((database) => {
    const existing = records<PurchaseRequest>(database.prepare("SELECT record FROM orders WHERE id=?").all(id))[0]
    if (!existing) throw new AdminError("Order not found.", 404)
    if (action === "remove") {
      database.prepare("DELETE FROM orders WHERE id=?").run(id)
    } else {
      database.prepare("UPDATE orders SET record=? WHERE id=?").run(JSON.stringify({ ...existing, status: action }), id)
    }
  })
}
