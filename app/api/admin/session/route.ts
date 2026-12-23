import { z } from "zod"
import { AdminError, adminFailure, adminJson, requireAdmin, type AdminAccess, type AdminSession } from "@/lib/server/admin-auth"
import { isLocalPreview, sameOrigin } from "@/lib/server/local-preview"
import { supabaseSession } from "@/lib/server/supabase"
import { orderFilterSchema } from "@/lib/admin-orders"

export const dynamic = "force-dynamic"

async function initialData(request: Request, access: AdminAccess): Promise<AdminSession> {
  const path = new URL(request.url).searchParams.get("initial")
  if (!path) return access.identity
  // Only these read-only admin views may be included in the session response.
  // The account and admin role have already been verified.
  try {
    let data: unknown
    if (path === "/media") {
      data = await (await import("@/lib/server/catalog-media")).listMedia(access)
    } else if (path === "/settings") {
      data = await (await import("@/lib/server/store-settings")).adminStoreSettings(access)
    } else {
      const { adminOverview, adminProducts, adminProduct, adminOrders } = await import("@/lib/server/admin-data")
      if (path === "/overview") data = await adminOverview(access)
      else if (path === "/products") data = await adminProducts(access)
      else if (/^\/products\/[0-9a-f-]{36}$/i.test(path)) data = await adminProduct(access, path.slice("/products/".length))
      else if (path.startsWith("/orders?")) {
        const filter = orderFilterSchema.safeParse(Object.fromEntries(new URLSearchParams(path.slice("/orders?".length))))
        if (filter.success) data = await adminOrders(access, filter.data)
      }
    }
    if (data !== undefined && data !== null) return { ...access.identity, initialQuery: { path, data } }
  } catch (error) {
    // A data outage should still let the administrator enter the panel and
    // retry the affected page independently.
    console.warn("Aura admin initial view unavailable", error instanceof Error ? error.message : "Unexpected error")
  }
  return access.identity
}

async function sessionResponse(request: Request, access: AdminAccess, authMs: number) {
  const start = performance.now()
  const session = await initialData(request, access)
  const response = adminJson(session)
  response.headers.set("Server-Timing", `auth;dur=${Math.round(authMs)}, initial-data;dur=${Math.round(performance.now() - start)}`)
  return response
}

export async function GET(request: Request) {
  try {
    const start = performance.now()
    const access = await requireAdmin(request)
    return await sessionResponse(request, access, performance.now() - start)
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
    const start = performance.now()
    const database = await supabaseSession()
    const { data, error } = await database.auth.signInWithPassword(parsed.data)
    if (error || !data.user) throw new AdminError("Invalid email or password.", 401)
    if (data.user.app_metadata.role !== "admin") {
      await database.auth.signOut({ scope: "local" })
      throw new AdminError("Administrator access is required.", 403)
    }
    return await sessionResponse(request, {
      identity: { id: data.user.id, email: data.user.email ?? "Administrator", local: false },
      database,
    }, performance.now() - start)
  } catch (error) {
    return adminFailure(error)
  }
}

export async function DELETE(request: Request) {
  try {
    if (!sameOrigin(request)) throw new AdminError("Invalid sign-out request.", 403)
    if (!isLocalPreview(request.headers.get("host"))) {
      const database = await supabaseSession()
      const { error } = await database.auth.signOut({ scope: "local" })
      if (error) throw new AdminError("Unable to sign out. Please try again.", 503)
    }
    return adminJson({ ok: true })
  } catch (error) {
    return adminFailure(error)
  }
}
