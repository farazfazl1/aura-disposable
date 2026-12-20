export const auraOrigin = "https://auradisposable.com"
export const auraSupabaseUrl = "https://mncupoetckqbndsnxehw.supabase.co"
export const auraSupabasePublishableKey = "sb_publishable_fNTbPc4FZ0VEc-SBveh-LA__7ZBJiyf"

export function auraSupabasePublicConfig(configuredUrl?: string, configuredKey?: string) {
  return configuredUrl && configuredKey
    ? { url: configuredUrl, key: configuredKey }
    : { url: auraSupabaseUrl, key: auraSupabasePublishableKey }
}
