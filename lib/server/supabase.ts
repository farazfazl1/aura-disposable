import { createClient } from "@supabase/supabase-js"
import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import { auraSupabasePublicConfig } from "@/lib/aura-project"

const publicConfig = () => auraSupabasePublicConfig(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
)

export function supabasePublic() {
  const { url, key } = publicConfig()
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  })
}

export async function supabaseSession() {
  const jar = await cookies()
  const { url, key } = publicConfig()
  return createServerClient(url, key, {
    cookieOptions: { name: "aura-admin-session", path: "/", sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" },
    cookies: {
      getAll: () => jar.getAll(),
      setAll(values) {
        for (const { name, value, options } of values) {
          jar.set(name, value, options)
        }
      },
    },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  })
}
