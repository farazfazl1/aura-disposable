import { z } from "zod"
import { productDataSchema } from "@/lib/catalog-model"
import { AdminError, adminFailure, adminJson, requireAdmin } from "@/lib/server/admin-auth"
import { adminProduct, saveProduct } from "@/lib/server/admin-data"

export const dynamic = "force-dynamic"
type Params = { params: Promise<{ id: string }> }

export async function GET(request: Request, { params }: Params) {
  try {
    const { id } = await params
    const product = await adminProduct(await requireAdmin(request), id)
    if (!product) throw new AdminError("Product not found.", 404)
    return adminJson(product)
  } catch (error) { return adminFailure(error) }
}

export async function PUT(request: Request, { params }: Params) {
  try {
    const access = await requireAdmin(request, true)
    const { id } = await params
    const parsed = z.object({ revision: z.number().int().positive(), data: productDataSchema }).safeParse(await request.json())
    if (!parsed.success) throw new AdminError(parsed.error.issues[0].message)
    return adminJson(await saveProduct(access, parsed.data.data, { id, revision: parsed.data.revision }))
  } catch (error) { return adminFailure(error) }
}
