import type { SupabaseClient } from "@supabase/supabase-js"
import { storeSettingsRecordSchema } from "@/lib/store-settings-validation"
import type { StoreSettingsUpdate } from "@/lib/store-settings"

const columns = "minimum_order_quantity,revision,updated_at"

function settingsFromRow(row: { minimum_order_quantity: number; revision: number; updated_at: string }) {
  return storeSettingsRecordSchema.parse({
    minimumOrderQuantity: row.minimum_order_quantity,
    revision: row.revision,
    updatedAt: row.updated_at,
  })
}

export async function readSupabaseStoreSettings(database: SupabaseClient) {
  const { data, error } = await database.from("aura_store_settings").select(columns).eq("id", 1).single()
  if (error || !data) throw new Error("Unable to load store settings.")
  return settingsFromRow(data)
}

export async function updateSupabaseStoreSettings(database: SupabaseClient, settings: StoreSettingsUpdate) {
  const { data, error } = await database.from("aura_store_settings")
    .update({ minimum_order_quantity: settings.minimumOrderQuantity })
    .eq("id", 1).eq("revision", settings.revision).select(columns).maybeSingle()
  if (error) throw new Error("Unable to save store settings.")
  return data ? settingsFromRow(data) : null
}
