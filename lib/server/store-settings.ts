import { cache } from "react"
import { unstable_noStore as noStore } from "next/cache"
import { headers } from "next/headers"
import { isLocalPreview } from "@/lib/server/local-preview"
import { localStoreSettings, saveLocalStoreSettings } from "@/lib/server/local-data"
import { supabasePublic } from "@/lib/server/supabase"
import { readSupabaseStoreSettings, updateSupabaseStoreSettings } from "@/lib/store-settings-db"
import { AdminError, type AdminAccess } from "@/lib/server/admin-auth"
import type { StoreSettings, StoreSettingsUpdate } from "@/lib/store-settings"

export const readPublicStoreSettings = cache(async (): Promise<StoreSettings> => {
  noStore()
  const settings = isLocalPreview((await headers()).get("host"))
    ? await localStoreSettings()
    : await readSupabaseStoreSettings(supabasePublic())
  return { minimumOrderQuantity: settings.minimumOrderQuantity }
})

export async function adminStoreSettings(access: AdminAccess) {
  return access.database ? readSupabaseStoreSettings(access.database) : localStoreSettings()
}

export async function saveStoreSettings(access: AdminAccess, settings: StoreSettingsUpdate) {
  const updated = access.database ? await updateSupabaseStoreSettings(access.database, settings) : await saveLocalStoreSettings(settings)
  if (!updated) throw new AdminError("Settings have changed. Reload the latest settings before saving again.", 409)
  return updated
}
