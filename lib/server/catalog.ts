import { cache } from "react"
import { unstable_noStore as noStore } from "next/cache"
import { headers } from "next/headers"
import { publishedProducts } from "@/lib/catalog-model"
import { readSupabaseProducts } from "@/lib/catalog-db"
import { isLocalPreview } from "@/lib/server/local-preview"
import { localProducts } from "@/lib/server/local-data"
import { supabasePublic } from "@/lib/server/supabase"

export const readPublicCatalog = cache(async () => {
  noStore()
  if (isLocalPreview((await headers()).get("host"))) return publishedProducts(await localProducts(true))
  return readSupabaseProducts(supabasePublic(), "storefront")
})
