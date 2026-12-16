export type PayKingsStatus = "processing" | "approved" | "declined" | "failed" | "unknown"

export type PayKingsOrder = {
  order_id: string
  fingerprint: string
  amount_cents: number
  status: PayKingsStatus
  transaction_id: string | null
}

export type PayKingsResult = {
  orderId: string
  amountCents: number
  status: PayKingsStatus
}

export const payKingsTestProduct = { name: "Payment verification", amountCents: 100 } as const

export type PayKingsPaymentTest = PayKingsResult | {
  status: "ready"
  amountCents: typeof payKingsTestProduct.amountCents
  tokenizationKey: string
}

export type PayKingsCharges = {
  shippingCents: number
  taxBasisPoints: number
  taxShipping: boolean
}

export type PayKingsCheckout =
  | { mode: "manual" | "unavailable" }
  | {
      mode: "test" | "live"
      tokenizationKey: string
      charges: PayKingsCharges
      billingZipRequired: boolean
    }

export const noCheckoutCharges: PayKingsCharges = { shippingCents: 0, taxBasisPoints: 0, taxShipping: false }

export function calculateCheckoutTotal(merchandiseCents: number, charges: PayKingsCharges) {
  const taxableCents = merchandiseCents + (charges.taxShipping ? charges.shippingCents : 0)
  const taxCents = Math.round(taxableCents * charges.taxBasisPoints / 10_000)

  return {
    merchandiseCents,
    shippingCents: charges.shippingCents,
    taxCents,
    totalCents: merchandiseCents + charges.shippingCents + taxCents,
  }
}
