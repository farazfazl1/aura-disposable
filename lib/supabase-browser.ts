import { createClient } from "@supabase/supabase-js"
import { auraSupabaseUrl } from "@/lib/aura-project"

const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const configuredKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

const auraPublishableKey = "sb_publishable_fNTbPc4FZ0VEc-SBveh-LA__7ZBJiyf"

export const supabase = configuredUrl && configuredKey
  ? createClient(configuredUrl, configuredKey)
  : createClient(auraSupabaseUrl, auraPublishableKey)
