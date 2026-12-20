import { isPaymentSample, PAYMENT_SAMPLE_UNIT_PRICE } from "@/lib/storeCatalog"

export type VolumeTier = {
  minQty: number
  unitPrice: number
}

// Base price a customer pays for a single vape.
export const BASE_UNIT_PRICE = 40

// This promotion is applied after the quantity-based unit price is calculated.
export const PERMANENT_DISCOUNT_PERCENT = 30

// Orders must reach this final total after all quantity and permanent discounts.
export const MINIMUM_ORDER_TOTAL = 160

export const MAX_ORDER_QUANTITY = 1000

// Wholesale volume tiers. Once the total order quantity reaches each threshold,
// every vape in the order drops to that unit price.
export const VOLUME_TIERS: VolumeTier[] = [
  { minQty: 1, unitPrice: 40 },
  { minQty: 5, unitPrice: 39 },
  { minQty: 10, unitPrice: 38 },
  { minQty: 20, unitPrice: 37 },
  { minQty: 30, unitPrice: 36 },
  { minQty: 50, unitPrice: 35 },
  { minQty: 100, unitPrice: 34 },
  { minQty: 250, unitPrice: 33 },
  { minQty: 500, unitPrice: 31 },
  { minQty: 1000, unitPrice: 30 },
]

export function unitPriceForQuantity(quantity: number): number {
  const qty = Math.max(1, Math.floor(quantity))
  let unitPrice = BASE_UNIT_PRICE

  for (const tier of VOLUME_TIERS) {
    if (qty >= tier.minQty) {
      unitPrice = tier.unitPrice
    } else {
      break
    }
  }

  return unitPrice
}

export function nextTierForQuantity(quantity: number): VolumeTier | null {
  const qty = Math.max(1, Math.floor(quantity))
  return VOLUME_TIERS.find((tier) => tier.minQty > qty) ?? null
}

export function volumeDiscountPercent(quantity: number): number {
  const unitPrice = unitPriceForQuantity(quantity)
  return Math.round((1 - unitPrice / BASE_UNIT_PRICE) * 10_000) / 100
}

export function effectiveDiscount(discountPercent: number | null | undefined) {
  return discountPercent ?? PERMANENT_DISCOUNT_PERCENT
}

export function quantityUnitPriceCents(basePriceCents: number, quantity: number) {
  return Math.round(basePriceCents * unitPriceForQuantity(quantity) / BASE_UNIT_PRICE)
}

export function basketItemUnitPrice(slug: string, regularUnitPrice: number) {
  return isPaymentSample(slug) ? PAYMENT_SAMPLE_UNIT_PRICE : regularUnitPrice
}

export type PricingItem = {
  slug: string
  quantity: number
  priceCents?: number
  discountPercent?: number | null
}

export function calculateBasketPricing(items: readonly PricingItem[]) {
  const regularQuantity = items.reduce((count, item) => count + (isPaymentSample(item.slug) ? 0 : item.quantity), 0)
  const sampleQuantity = items.reduce((count, item) => count + (isPaymentSample(item.slug) ? item.quantity : 0), 0)
  const productSubtotals = new Map<string, number>()
  const lines = items.map((item) => {
    const sample = isPaymentSample(item.slug)
    const basePriceCents = sample ? PAYMENT_SAMPLE_UNIT_PRICE * 100 : (item.priceCents ?? BASE_UNIT_PRICE * 100)
    const unitPriceCents = sample ? basePriceCents : quantityUnitPriceCents(basePriceCents, regularQuantity)
    const discountPercent = sample ? 0 : effectiveDiscount(item.discountPercent)
    const baseSubtotalCents = basePriceCents * item.quantity
    const volumeSubtotalCents = unitPriceCents * item.quantity
    // Round each product's discount once, even when its units span several cart lines.
    const discountBasisPoints = Math.round(discountPercent * 100)
    const productKey = JSON.stringify([item.slug, basePriceCents, discountBasisPoints])
    const previousSubtotal = productSubtotals.get(productKey) ?? 0
    const productSubtotal = previousSubtotal + volumeSubtotalCents
    productSubtotals.set(productKey, productSubtotal)
    const discountCents = Math.round(productSubtotal * discountBasisPoints / 10_000)
      - Math.round(previousSubtotal * discountBasisPoints / 10_000)
    return {
      basePriceCents, unitPriceCents, discountPercent, baseSubtotalCents,
      volumeSubtotalCents, discountCents, totalCents: volumeSubtotalCents - discountCents,
    }
  })
  const baseSubtotalCents = lines.reduce((sum, line) => sum + line.baseSubtotalCents, 0)
  const volumeSubtotalCents = lines.reduce((sum, line) => sum + line.volumeSubtotalCents, 0)
  const discountCents = lines.reduce((sum, line) => sum + line.discountCents, 0)
  const totalCents = volumeSubtotalCents - discountCents

  const paymentTest = regularQuantity === 0 && sampleQuantity > 0
  const merchandiseCents = totalCents - sampleQuantity * PAYMENT_SAMPLE_UNIT_PRICE * 100
  const amountToMinimum = paymentTest ? 0 : Math.max(0, MINIMUM_ORDER_TOTAL * 100 - merchandiseCents) / 100

  return {
    regularQuantity,
    paymentTest,
    amountToMinimum,
    lines,
    pricing: {
      quantity: regularQuantity + sampleQuantity,
      unitPrice: unitPriceForQuantity(regularQuantity),
      baseSubtotal: baseSubtotalCents / 100,
      volumeSubtotal: volumeSubtotalCents / 100,
      volumeSavings: (baseSubtotalCents - volumeSubtotalCents) / 100,
      permanentDiscount: discountCents / 100,
      total: totalCents / 100,
      totalCents,
    },
  }
}

export function calculateOrderPricing(quantity: number) {
  return calculateBasketPricing([{ slug: "", quantity: Math.min(MAX_ORDER_QUANTITY, Math.max(0, Math.floor(quantity))) }]).pricing
}
