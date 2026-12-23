import { z } from "zod"
import { isMinimumOrderQuantity } from "@/lib/store-settings"

const minimumOrderQuantitySchema = z.custom<number>(isMinimumOrderQuantity, "Enter a whole number between 1 and 1,000.")

export const storeSettingsUpdateSchema = z.object({
  minimumOrderQuantity: minimumOrderQuantitySchema,
  revision: z.number().int().positive(),
}).strict()

export const storeSettingsRecordSchema = storeSettingsUpdateSchema.extend({
  updatedAt: z.string(),
})
