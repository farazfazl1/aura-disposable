import { MAX_ORDER_QUANTITY } from "@/lib/pricing"

export const DEFAULT_MINIMUM_ORDER_QUANTITY = 6

export type StoreSettings = { minimumOrderQuantity: number }
export type StoreSettingsUpdate = StoreSettings & { revision: number }
export type StoreSettingsRecord = StoreSettingsUpdate & { updatedAt: string }

export function isMinimumOrderQuantity(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= MAX_ORDER_QUANTITY
}

export function minimumOrderMessage(quantity: number) {
  return `Minimum order is ${quantity.toLocaleString("en-US")} ${quantity === 1 ? "item" : "items"}.`
}

export function additionalItemsMessage(quantity: number) {
  return `Add ${quantity.toLocaleString("en-US")} more ${quantity === 1 ? "item" : "items"}`
}
