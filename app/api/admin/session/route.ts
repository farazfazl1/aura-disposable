import { z } from "zod"
import { AdminError, adminFailure, adminJson, requireAdmin } from "@/lib/server/admin-auth"
import { isLocalPreview, sameOrigin } from "@/lib/server/local-preview"
import { supabaseSession } from "@/lib/server/supabase"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  try {
    const { identity } = await requireAdmin(request)
    return adminJson(identity)
  } catch (error) {
    return adminFailure(error)
  }
}

export async function POST(request: Request) {
  try {
    if (!sameOrigin(request)) throw new AdminError("Invalid sign-in request.", 403)
    if (isLocalPreview(request.headers.get("host"))) return GET(request)
    const parsed = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(512) })
      .safeParse(await request.json())
    if (!parsed.success) throw new AdminError("Enter your email and password.")
    const database = supabaseSession()
    const { data, error } = await database.auth.signInWithPassword(parsed.data)
    if (error || !data.user) throw new AdminError("Invalid email or password.", 401)
    if (data.user.app_metadata.role !== "admin") {
      await database.auth.signOut({ scope: "local" })
      throw new AdminError("Administrator access is required.", 403)
    }
    return adminJson({ id: data.user.id, email: data.user.email ?? "Administrator", local: false })
  } catch (error) {
    return adminFailure(error)
  }
}

export async function DELETE(request: Request) {
  try {
    if (!sameOrigin(request)) throw new AdminError("Invalid sign-out request.", 403)
    if (!isLocalPreview(request.headers.get("host"))) {
      const { error } = await supabaseSession().auth.signOut({ scope: "local" })
      if (error) throw new AdminError("Unable to sign out. Please try again.", 503)
    }
    return adminJson({ ok: true })
  } catch (error) {
    return adminFailure(error)
  }
}
