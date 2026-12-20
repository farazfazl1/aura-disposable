import { createClient } from "@supabase/supabase-js"
import { auraSupabasePublicConfig } from "@/lib/aura-project"

const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const configuredKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

const { url, key } = auraSupabasePublicConfig(configuredUrl, configuredKey)

export const supabase = createClient(url, key)
