import type { SupabaseClient } from "@supabase/supabase-js"
import { isLocalPreview, sameOrigin } from "@/lib/server/local-preview"
import { supabaseSession } from "@/lib/server/supabase"
import type { AdminInitialQuery } from "@/lib/admin-session-query"

export class AdminError extends Error {
  constructor(message: string, public readonly status = 400) {
    super(message)
  }
}

export type AdminIdentity = { id: string; email: string; local: boolean }
export type AdminSession = AdminIdentity & { initialQuery?: AdminInitialQuery }
export type AdminAccess = { identity: AdminIdentity; database: SupabaseClient | null }

export async function requireAdmin(request: Request, mutation = false): Promise<AdminAccess> {
  if (mutation && !sameOrigin(request)) throw new AdminError("Request must originate from the Aura admin panel.", 403)
  if (isLocalPreview(request.headers.get("host"))) {
    return { identity: { id: "local-admin", email: "Local administrator", local: true }, database: null }
  }
  const database = await supabaseSession()
  const { data: { user }, error } = await database.auth.getUser()
  if (error && (error.name === "AuthRetryableFetchError" || (error.status ?? 0) >= 500)) {
    throw new AdminError("Unable to verify your session right now. Please try again.", 503)
  }
  if (error || !user) throw new AdminError("Sign in to continue.", 401)
  if (user.app_metadata.role !== "admin") throw new AdminError("Administrator access is required.", 403)
  return { identity: { id: user.id, email: user.email ?? "Administrator", local: false }, database }
}

export function adminJson(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } })
}

export function adminFailure(error: unknown) {
  if (error instanceof AdminError) return adminJson({ error: error.message }, error.status)
  console.error("Aura admin request failed", error instanceof Error ? error.message : "Unexpected error")
  return adminJson({ error: "The request could not be completed. Please try again." }, 503)
}
