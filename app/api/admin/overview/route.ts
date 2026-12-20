import { adminFailure, adminJson, requireAdmin } from "@/lib/server/admin-auth"
import { adminOverview } from "@/lib/server/admin-data"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  try {
    return adminJson(await adminOverview(await requireAdmin(request)))
  } catch (error) { return adminFailure(error) }
}
