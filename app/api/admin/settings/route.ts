import { AdminError, adminFailure, adminJson, requireAdmin } from "@/lib/server/admin-auth"
import { adminStoreSettings, saveStoreSettings } from "@/lib/server/store-settings"
import { storeSettingsUpdateSchema } from "@/lib/store-settings-validation"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  try {
    return adminJson(await adminStoreSettings(await requireAdmin(request)))
  } catch (error) { return adminFailure(error) }
}

export async function PUT(request: Request) {
  try {
    const access = await requireAdmin(request, true)
    const parsed = storeSettingsUpdateSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) throw new AdminError("Enter a whole number between 1 and 1,000.")
    return adminJson(await saveStoreSettings(access, parsed.data))
  } catch (error) { return adminFailure(error) }
}
