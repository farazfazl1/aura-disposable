import type { SupabaseClient } from "@supabase/supabase-js"
import { productDataSchema, publishedProducts, storefrontStatuses, type ProductRecord } from "@/lib/catalog-model"

export type CatalogRow = {
  id: string
  slug: string
  status: ProductRecord["status"]
  body: Omit<ProductRecord, "id" | "slug" | "revision" | "createdAt" | "updatedAt" | "status">
  revision: number
  created_at: string
  updated_at: string
}

export const catalogColumns = "id,slug,status,body,revision,created_at,updated_at"

export function recordFromRow(row: CatalogRow): ProductRecord {
  const data = productDataSchema.parse({ ...row.body, status: row.status })
  return {
    ...data, id: row.id, slug: row.slug, revision: row.revision,
    createdAt: row.created_at, updatedAt: row.updated_at,
  }
}

type CatalogVisibility = "active" | "storefront" | "all"

export async function readCatalogRows(database: SupabaseClient, visibility: CatalogVisibility = "active") {
  const pageSize = 250
  const records: ProductRecord[] = []
  for (let offset = 0; ; offset += pageSize) {
    let query = database.from("aura_catalog_products").select(catalogColumns)
      .order("created_at", { ascending: true }).order("id", { ascending: true })
      .range(offset, offset + pageSize - 1)
    if (visibility === "active") query = query.eq("status", "active")
    if (visibility === "storefront") query = query.in("status", storefrontStatuses)
    const { data, error } = await query
    if (error) throw new Error("Unable to load the product catalog.")
    records.push(...((data ?? []) as CatalogRow[]).map(recordFromRow))
    if (!data || data.length < pageSize) return records
  }
}

export async function readSupabaseProducts(database: SupabaseClient, visibility: "active" | "storefront" = "active") {
  return publishedProducts(await readCatalogRows(database, visibility))
}
