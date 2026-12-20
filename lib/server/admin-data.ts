import { randomUUID } from "node:crypto"
import { activeVariantCount, type ProductData, type ProductRecord, slugForName } from "@/lib/catalog-model"
import { catalogColumns, type CatalogRow, readCatalogRows, recordFromRow } from "@/lib/catalog-db"
import { ORDER_PAGE_SIZE, type OrderFilter, type PurchaseRequest, type DeliveryStatus, purchaseColumns } from "@/lib/admin-orders"
import { AdminError, type AdminAccess } from "@/lib/server/admin-auth"
import { validateProductMedia } from "@/lib/server/catalog-media"
import { changeLocalOrder, localOrders, localOverview, localProduct, localProducts, saveLocalProduct } from "@/lib/server/local-data"

// Payment verification rows are displayed in the full order list, without delivery actions.
const deliveryOrders = String.raw`paykings_transaction_id.is.null,delivery_note.is.null,delivery_note.not.like."%\"paymentTest\":true%"`

export function adminProducts(access: AdminAccess) {
  return access.database ? readCatalogRows(access.database, "all") : localProducts()
}

export async function adminProduct(access: AdminAccess, id: string) {
  if (!access.database) return localProduct(id)
  const { data, error } = await access.database.from("aura_catalog_products").select(catalogColumns).eq("id", id).maybeSingle()
  if (error) throw new AdminError("Unable to load the product.", 503)
  return data ? recordFromRow(data as CatalogRow) : null
}

export async function saveProduct(access: AdminAccess, data: ProductData, existing?: { id: string; revision: number }): Promise<ProductRecord> {
  await validateProductMedia(access, data)
  if (!access.database) return saveLocalProduct(data, access.identity.id, existing)
  const { status, ...body } = data
  const table = () => access.database!.from("aura_catalog_products")
  if (existing) {
    const { data: row, error } = await table().update({ status, body })
      .eq("id", existing.id).eq("revision", existing.revision).select(catalogColumns).maybeSingle()
    if (error) throw new AdminError("The product could not be saved.", 503)
    if (!row) throw new AdminError("This product has changed. Reload it before saving again.", 409)
    return recordFromRow(row as CatalogRow)
  }

  const base = slugForName(data.name)
  for (let attempt = 0; attempt < 8; attempt++) {
    const slug = attempt === 0 && base !== "sample" ? base : `${base}-${randomUUID().slice(0, 8)}`
    const { data: row, error } = await table().insert({ slug, status, body }).select(catalogColumns).single()
    if (!error) return recordFromRow(row as CatalogRow)
    if (error.code !== "23505") throw new AdminError("The product could not be created.", 503)
  }
  throw new AdminError("Could not create a unique product link. Try again.", 409)
}

export async function adminOrders(access: AdminAccess, filter: OrderFilter) {
  if (!access.database) return localOrders(filter)
  const start = (filter.page - 1) * ORDER_PAGE_SIZE
  let query = access.database.from("purchase_requests").select(purchaseColumns, { count: "exact" })
    .order("created_at", { ascending: false }).order("id").range(start, start + ORDER_PAGE_SIZE - 1)
  if (filter.status === "pending") query = query.or("status.eq.pending,status.is.null")
  else if (filter.status !== "all") query = query.eq("status", filter.status)
  if (filter.status !== "all") query = query.or(deliveryOrders)
  if (filter.payment === "paid") query = query.not("paykings_transaction_id", "is", null)
  if (filter.payment === "manual") query = query.is("paykings_transaction_id", null)
  const search = filter.search.replace(/[%"(),\\_]/g, " ").trim()
  if (search) query = query.or(["name", "email", "phone", "product_name", "paykings_order_id", "paykings_transaction_id"]
    .map((column) => `${column}.ilike."%${search}%"`).join(","))
  const { data, count, error } = await query
  if (error) throw new AdminError("Unable to load orders.", 503)
  return { orders: (data ?? []) as PurchaseRequest[], total: count ?? 0 }
}

export async function updateOrder(access: AdminAccess, id: string, action: DeliveryStatus | "remove") {
  if (!access.database) return changeLocalOrder(id, action)
  const table = access.database.from("purchase_requests")
  const query = action === "remove" ? table.delete() : table.update({ status: action })
  const { data, error } = await query.eq("id", id).select("id").maybeSingle()
  if (error) throw new AdminError("The order could not be updated.", 503)
  if (!data) throw new AdminError("Order not found.", 404)
}

export async function adminOverview(access: AdminAccess) {
  const loadOrders = async () => {
    if (!access.database) return localOverview()
    const [firstPage, pending] = await Promise.all([
      access.database.from("purchase_requests").select(purchaseColumns, { count: "exact" })
        .order("created_at", { ascending: false }).order("id").range(0, ORDER_PAGE_SIZE - 1),
      access.database.from("purchase_requests").select("id", { count: "exact", head: true })
        .or("status.eq.pending,status.is.null").or(deliveryOrders),
    ])
    if (firstPage.error || pending.error) throw new AdminError("Unable to load the dashboard.", 503)
    const orders = (firstPage.data ?? []) as PurchaseRequest[]
    return {
      pending: pending.count ?? 0,
      recent: orders.slice(0, 5),
      initialOrders: { orders, total: firstPage.count ?? 0 },
    }
  }
  const [catalog, orders] = await Promise.all([adminProducts(access), loadOrders()])
  const active = catalog.filter((product) => product.status === "active")
  const products = {
    active: active.length, drafts: catalog.filter((product) => product.status === "draft").length,
    inactive: catalog.filter((product) => product.status === "inactive").length,
    variants: active.reduce((sum, product) => sum + activeVariantCount(product), 0),
    outOfStock: active.filter((product) => activeVariantCount(product) === 0).length,
    recentProducts: catalog.filter((product) => product.status !== "archived")
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4),
  }
  return { ...products, ...orders }
}
