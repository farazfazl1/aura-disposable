import { orderFilterSchema } from "@/lib/admin-orders"
import { AdminError, adminFailure, adminJson, requireAdmin } from "@/lib/server/admin-auth"
import { adminOrders } from "@/lib/server/admin-data"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  try {
    const access = await requireAdmin(request)
    const parsed = orderFilterSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams))
    if (!parsed.success) throw new AdminError("Invalid order filter.")
    return adminJson(await adminOrders(access, parsed.data))
  } catch (error) { return adminFailure(error) }
}
