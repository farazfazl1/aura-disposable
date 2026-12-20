import { productDataSchema } from "@/lib/catalog-model"
import { AdminError, adminFailure, adminJson, requireAdmin } from "@/lib/server/admin-auth"
import { adminProducts, saveProduct } from "@/lib/server/admin-data"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  try {
    return adminJson(await adminProducts(await requireAdmin(request)))
  } catch (error) { return adminFailure(error) }
}

export async function POST(request: Request) {
  try {
    const access = await requireAdmin(request, true)
    const parsed = productDataSchema.safeParse(await request.json())
    if (!parsed.success) throw new AdminError(parsed.error.issues[0].message)
    return adminJson(await saveProduct(access, parsed.data), 201)
  } catch (error) { return adminFailure(error) }
}
