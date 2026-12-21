import { z } from "zod"
import { deliveryStatuses } from "@/lib/admin-orders"
import { AdminError, adminFailure, adminJson, requireAdmin } from "@/lib/server/admin-auth"
import { updateOrder } from "@/lib/server/admin-data"

export const dynamic = "force-dynamic"

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await requireAdmin(request, true)
    const { id } = await params
    const parsed = z.object({ action: z.enum([...deliveryStatuses, "remove"]) }).safeParse(await request.json())
    if (!parsed.success) throw new AdminError("Select an order status.")
    await updateOrder(access, id, parsed.data.action)
    return adminJson({ ok: true })
  } catch (error) { return adminFailure(error) }
}
