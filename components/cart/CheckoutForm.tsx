"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowLeft, CircleCheck, Loader2 } from "lucide-react"
import { useCart } from "@/components/cart/CartProvider"
import CheckoutAddressFields from "@/components/cart/CheckoutAddressFields"
import CheckoutRecommendations from "@/components/cart/CheckoutRecommendations"
import PayKingsCardFields, { type PayKingsCardHandle } from "@/components/cart/PayKingsCardFields"
import { SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { useToast } from "@/hooks/use-toast"
import { checkoutAddressSchema, deliveryAddressSchema, type CheckoutAddress } from "@/lib/checkout-address"
import { calculateCheckoutTotal, noCheckoutCharges, type PayKingsCheckout, type PayKingsResult } from "@/lib/paykings-checkout"
import { additionalItemsMessage, minimumOrderMessage } from "@/lib/store-settings"
import { useCatalog } from "@/components/CatalogProvider"

type CheckoutFormProps = {
  checkout: PayKingsCheckout
  onBack: () => void
  onComplete: () => void
}

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
})

const emailPattern = "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"
const phonePattern = "^\\+?1?\\s?\\(?[2-9]\\d{2}\\)?[\\s.\\-]?\\d{3}[\\s.\\-]?\\d{4}$"
const minIntervalMs = 60000
const checkoutUrl = "/api/checkout/paykings"
const emptyAddress: CheckoutAddress = { street: "", city: "", state: "", zipCode: "" }

type PaymentAttempt = { id: string; basket: string; retry?: boolean }

export function paymentAttemptStorageKey(testMode: boolean) {
  return testMode ? "aura-paykings-test-attempt" : "aura-paykings-live-attempt"
}

export function readPaymentAttempt(testMode: boolean): PaymentAttempt | null {
  try {
    const saved = window.sessionStorage.getItem(paymentAttemptStorageKey(testMode))
    if (!saved) return null
    const attempt = JSON.parse(saved) as Partial<PaymentAttempt>
    if (typeof attempt.id === "string" && typeof attempt.basket === "string") {
      return { id: attempt.id, basket: attempt.basket, retry: attempt.retry === true }
    }
  } catch { /* The checkout can continue when storage is unavailable. */ }
  return null
}

const inputClass =
  "w-full rounded-xl border border-[#cbd6cd] bg-[#f7f6f2] px-4 py-3 text-[#17201b] placeholder:text-[#98a39b] focus:outline-none focus:ring-2 focus:ring-[#6f42c1]/20"

export default function CheckoutForm({ checkout, onBack, onComplete }: CheckoutFormProps) {
  const {
    items,
    paymentTest,
    minimumOrderQuantity,
    itemsToMinimum,
    baseSubtotal,
    volumeSubtotal,
    permanentDiscount,
    total,
    unavailableCount, overQuantityLimit,
    clearBasket,
  } = useCart()
  const { toast } = useToast()
  const { refreshCatalog } = useCatalog()

  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [deliveryAddress, setDeliveryAddress] = useState<CheckoutAddress>({ ...emptyAddress, state: "CA" })
  const [billingAddress, setBillingAddress] = useState<CheckoutAddress>(emptyAddress)
  const [sameBillingAddress, setSameBillingAddress] = useState(true)
  const [deliveryArea, setDeliveryArea] = useState("orange-county")
  const [honeypot, setHoneypot] = useState("")
  const [error, setError] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [cardReady, setCardReady] = useState(false)
  const [paymentAttempt, setPaymentAttempt] = useState<PaymentAttempt | null>(null)
  const [receipt, setReceipt] = useState<PayKingsResult | null>(null)
  const cardFields = useRef<PayKingsCardHandle>(null)
  const submittingPayment = useRef(false)
  const testMode = checkout.mode === "test"
  const online = checkout.mode === "test" || checkout.mode === "live" ? checkout : null
  const attemptStorageKey = paymentAttemptStorageKey(testMode)
  const charges = paymentTest ? noCheckoutCharges : online?.charges ?? noCheckoutCharges
  const checkoutTotal = calculateCheckoutTotal(Math.round(total * 100), charges)

  const isEligible = deliveryArea === "orange-county"
  const meetsMinimumOrder = itemsToMinimum === 0
  const blocked = unavailableCount > 0 || overQuantityLimit
  const paymentUnavailable = checkout.mode === "unavailable" || (paymentTest && !online)
  const checkingPayment = Boolean(paymentAttempt && (!paymentAttempt.retry || !online || blocked || !meetsMinimumOrder || items.length === 0))
  const totalSavings = baseSubtotal - total
  const basket = JSON.stringify(items.map((item) => [item.id, item.quantity]))

  useEffect(() => {
    setPaymentAttempt(readPaymentAttempt(testMode))
  }, [testMode])

  function rememberPaymentAttempt(attempt: PaymentAttempt | null) {
    if (attempt) window.sessionStorage.setItem(attemptStorageKey, JSON.stringify(attempt))
    else window.sessionStorage.removeItem(attemptStorageKey)
    setPaymentAttempt(attempt)
  }

  function showPaymentResult(result: PayKingsResult, attempt: PaymentAttempt) {
    if (result.status === "processing" || result.status === "unknown") {
      rememberPaymentAttempt({ id: attempt.id, basket: attempt.basket })
      setError(`Order ${result.orderId} is awaiting payment confirmation. Check its status before trying again.`)
      return
    }

    setCardReady(false)
    rememberPaymentAttempt(null)
    if (result.status === "approved") {
      if (attempt.basket === basket) clearBasket()
      setReceipt(result)
    } else {
      setError(result.status === "declined"
        ? "PayKings declined the payment. Check the card details and try again."
        : "PayKings could not process the payment. Check the card details and try again.")
    }
  }

  function checkPayment(attempt: PaymentAttempt) {
    return fetch(`${checkoutUrl}?attemptId=${encodeURIComponent(attempt.id)}`, { cache: "no-store" })
  }

  async function submitPaymentOrder() {
    if (submittingPayment.current) return
    submittingPayment.current = true
    setIsSubmitting(true)
    setError("")
    let paymentSent = false

    try {
      if (paymentAttempt && checkingPayment) {
        const status = await checkPayment(paymentAttempt)
        if (status.status === 404) {
          setCardReady(false)
          rememberPaymentAttempt({ ...paymentAttempt, retry: true })
          setError(online && !blocked && meetsMinimumOrder && items.length > 0
            ? "No order has been found yet. Enter your card details to retry this same payment."
            : "No order has been found yet. Check the status again or review your basket before retrying.")
          return
        }
        if (!status.ok) throw new Error("The order status is unavailable. Try checking again.")
        showPaymentResult(await status.json() as PayKingsResult, paymentAttempt)
        return
      }

      const paymentToken = await cardFields.current?.requestToken()
      if (!paymentToken) throw new Error("The card fields are not ready.")
      // A status lookup can race the first request. Reuse its ID even after a 404.
      const attempt = paymentAttempt
        ? { id: paymentAttempt.id, basket: paymentAttempt.basket }
        : { id: crypto.randomUUID(), basket }
      rememberPaymentAttempt(attempt)
      paymentSent = true

      const response = await fetch(checkoutUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attemptId: attempt.id,
          paymentToken,
          name,
          email,
          phone,
          address: deliveryAddress,
          billingAddress: sameBillingAddress ? undefined : billingAddress,
          deliveryArea,
          expectedAmountCents: checkoutTotal.totalCents,
          items: items.map(({ slug, format, color, colorId, quantity }) => ({ slug, format, color, colorId, quantity })),
        }),
      })
      if ([400, 403, 413].includes(response.status)) {
        setCardReady(false)
        rememberPaymentAttempt(paymentAttempt ? { ...attempt, retry: true } : null)
        const result = await response.json() as { error?: string }
        await refreshCatalog()
        setError(result.error ?? "Check the order details and try again.")
        return
      }
      if (!response.ok) throw new Error("The order status is unavailable.")
      let result = await response.json() as PayKingsResult
      if (!testMode && result.status === "processing") {
        for (let retry = 0; retry < 4 && result.status === "processing"; retry++) {
          await new Promise((resolve) => setTimeout(resolve, 1250))
          const status = await checkPayment(attempt)
          if (!status.ok) break
          result = await status.json() as PayKingsResult
        }
      }
      showPaymentResult(result, attempt)
    } catch (failure) {
      setError(paymentSent
        ? "Checkout could not confirm the payment result. Check the same order before trying again."
        : failure instanceof Error ? failure.message : "Online payment is unavailable.")
    } finally {
      submittingPayment.current = false
      setIsSubmitting(false)
    }
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (checkingPayment) {
      await submitPaymentOrder()
      return
    }
    if (paymentUnavailable) return
    if (blocked) { setError("Review your basket before placing an order."); return }
    if (isSubmitting) return

    if (!isEligible) {
      setError("We can only fulfill orders within Orange County.")
      return
    }
    if (items.length === 0) {
      setError("Your basket is empty.")
      return
    }
    if (!meetsMinimumOrder) {
      setError(minimumOrderQuantity === null ? "Checkout settings are temporarily unavailable." : minimumOrderMessage(minimumOrderQuantity))
      return
    }
    if (honeypot.trim()) {
      setError("Unable to place the order.")
      return
    }
    const now = Date.now()
    const last =
      typeof window !== "undefined" ? window.localStorage.getItem("basketOrderLastSubmitted") : null
    if (!online && last && now - Number(last) < minIntervalMs) {
      setError("Please wait a moment before placing another order.")
      return
    }
    const emailValue = email.trim()
    const phoneValue = phone.trim()
    if (!new RegExp(emailPattern).test(emailValue)) {
      setError("Enter a valid email address.")
      return
    }
    if (!new RegExp(phonePattern).test(phoneValue)) {
      setError("Enter a valid US phone number.")
      return
    }

    const delivery = deliveryAddressSchema.safeParse(deliveryAddress)
    if (!delivery.success) {
      setError("Enter a valid street address, city, and ZIP code for delivery in California.")
      return
    }

    if (online) {
      if (!sameBillingAddress && !checkoutAddressSchema.safeParse(billingAddress).success) {
        setError("Enter the street address, city, state, and ZIP code for your card.")
        return
      }
      await submitPaymentOrder()
      return
    }
    setIsSubmitting(true)
    setError("")

    try {
      const response = await fetch("/api/checkout/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(), email: emailValue, phone: phoneValue, address: delivery.data,
          deliveryArea, expectedAmountCents: checkoutTotal.totalCents,
          items: items.map(({ slug, format, color, colorId, quantity }) => ({ slug, format, color, colorId, quantity })),
        }),
      })
      if (!response.ok) {
        const result = await response.json() as { error?: string }
        await refreshCatalog()
        setError(result.error ?? "Unable to place the order right now.")
        setIsSubmitting(false)
        return
      }
    } catch {
      setError("Unable to place the order right now.")
      setIsSubmitting(false)
      return
    }

    window.localStorage.setItem("basketOrderLastSubmitted", String(now))
    clearBasket()
    setIsSubmitting(false)
    onComplete()
    toast({
      title: "Order received",
      description: "Aura will contact you shortly to confirm delivery.",
    })
  }

  if (receipt) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
        <CircleCheck size={44} className="mb-4 text-[#087f5b]" aria-hidden="true" />
        <SheetTitle className="text-2xl font-black text-[#17201b]">{testMode ? "Test payment approved" : "Payment confirmed"}</SheetTitle>
        <SheetDescription className="sr-only">PayKings confirmed the order payment.</SheetDescription>
        <p className="mt-2 text-sm text-[#536057]">{currency.format(receipt.amountCents / 100)} · {testMode ? "PayKings test mode" : "PayKings"}</p>
        <div className="mt-5 w-full rounded-2xl border border-[#dfe5df] bg-[#fffefa] p-4">
          <p className="text-xs font-semibold text-[#536057]">{testMode ? "Test order" : "Order reference"}</p>
          <p className="mt-1 break-all font-mono text-xs font-medium text-[#17201b]">{receipt.orderId}</p>
        </div>
        <button
          type="button"
          onClick={onComplete}
          className="mt-6 w-full rounded-full bg-[#17201b] px-5 py-3 text-sm font-bold text-white"
        >
          Continue shopping
        </button>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-[#dfe5df] px-6 pb-5 pt-7">
        <button
          type="button"
          onClick={onBack}
          disabled={isSubmitting}
          className="rounded-full p-2 text-[#46554c] transition-colors hover:bg-[#eef1ea] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6f42c1]/40"
          aria-label="Back to basket"
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        <div>
          <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#a16207]">Aura store</p>
          <SheetTitle className="text-2xl font-black uppercase tracking-[-0.04em] text-[#17201b]">Checkout</SheetTitle>
          <SheetDescription className="sr-only">Review your basket and enter delivery details.</SheetDescription>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate={checkingPayment} className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {!paymentTest && <div className="mb-4 rounded-2xl border border-[#c9b4e8] bg-[#17201b] p-4 text-white shadow-[0_14px_40px_rgba(23,32,27,0.18)]">
            <div className="flex items-center justify-between gap-3">
              <span className="rounded-full bg-gradient-to-r from-[#6f42c1] via-[#a16207] to-[#087f5b] px-3 py-1 text-[10px] font-black uppercase tracking-[0.16em]">
                Product discounts
              </span>
              <span className="text-xs font-semibold text-white/60">applied after bulk pricing</span>
            </div>
            <div className="mt-3 flex items-end justify-between gap-3">
              <div>
                <p className="text-xs text-white/55">You save</p>
                <p className="text-3xl font-black tracking-[-0.03em] text-[#7fd6b8]">{currency.format(totalSavings)}</p>
                <p className="mt-1 text-xs text-white/55">bulk savings + product discounts</p>
              </div>
              <div className="text-right">
                <p className="text-sm text-white/45 line-through">{currency.format(volumeSubtotal)}</p>
                <p className="text-2xl font-black">{currency.format(total)}</p>
              </div>
            </div>
          </div>}

          <div className="mb-4 rounded-2xl border border-[#dfe5df] bg-[#fffefa] p-4">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#657068]">Order summary</p>
            <ul className="space-y-1.5 text-sm">
              {items.map((item) => (
                <li key={item.id} className="flex justify-between gap-3 text-[#46554c]">
                  <span className="min-w-0 truncate">
                    {item.quantity}× {item.name}{" "}
                    <span className="text-[#89938c]">
                      ({item.format}{item.color ? ` · ${item.color}` : ""})
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold text-[#17201b]">
                    {item.pricing ? currency.format(item.pricing.volumeSubtotalCents / 100) : "Unavailable"}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-3 space-y-2 border-t border-[#eef0ea] pt-3 text-sm">
              {!paymentTest && (
                <>
                  <div className="flex justify-between gap-3 text-[#657068]">
                    <span>Volume subtotal</span>
                    <span className="font-semibold text-[#17201b]">{currency.format(volumeSubtotal)}</span>
                  </div>
                  <div className="flex justify-between gap-3 text-[#087f5b]">
                    <span>Product discounts</span>
                    <span className="font-bold">−{currency.format(permanentDiscount)}</span>
                  </div>
                </>
              )}
              {!paymentTest && checkout.mode === "live" && (<>
                <div className="flex justify-between gap-3 text-[#657068]">
                  <span>Delivery</span>
                  <span>{checkoutTotal.shippingCents ? currency.format(checkoutTotal.shippingCents / 100) : "Arranged after checkout"}</span>
                </div>
                {checkoutTotal.taxCents > 0 && (
                  <div className="flex justify-between gap-3 text-[#657068]">
                    <span>Sales tax</span>
                    <span>{currency.format(checkoutTotal.taxCents / 100)}</span>
                  </div>
                )}
              </>)}
              <div className="flex justify-between gap-3 border-t border-[#eef0ea] pt-2 font-bold text-[#17201b]">
                <span>Total</span>
                <span>{currency.format(checkoutTotal.totalCents / 100)}</span>
              </div>
            </div>
          </div>

          {!paymentTest && <CheckoutRecommendations />}

          <p className="mb-4 rounded-xl border border-[#e6c970] bg-[#fff7dc] p-3 text-xs leading-5 text-[#805b0b]">
            {testMode && "PayKings is in test mode. Use test card details. "}
            {checkout.mode === "live" && "Card payments are processed by PayKings. "}
            {checkout.mode === "manual" && !paymentTest && <>Payment is not collected online — you&apos;ll pay the courier at the door. </>}
            {paymentUnavailable && "Online payment is temporarily unavailable. "}
            {paymentTest ? "Sample orders are for payment verification only." : (
              <>We currently deliver within Orange County, CA. {minimumOrderQuantity === null
                ? <>Checkout settings are temporarily unavailable. <button type="button" className="font-semibold underline" onClick={() => void refreshCatalog()}>Retry</button>.</>
                : minimumOrderMessage(minimumOrderQuantity)}</>
            )}
          </p>

          <div className="hidden">
            <label htmlFor="basket-website">Website</label>
            <input
              id="basket-website"
              name="website"
              value={honeypot}
              onChange={(event) => setHoneypot(event.target.value)}
              tabIndex={-1}
              autoComplete="off"
            />
          </div>

          <div className="grid gap-4">
            <div className="grid gap-1.5">
              <label className="text-sm font-medium text-[#536057]" htmlFor="checkout-name">
                Name
              </label>
              <input
                id="checkout-name"
                name="name"
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={inputClass}
                placeholder="Your full name"
              />
            </div>
            <div className="grid gap-1.5">
              <label className="text-sm font-medium text-[#536057]" htmlFor="checkout-email">
                Email
              </label>
              <input
                id="checkout-email"
                name="email"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                pattern={emailPattern}
                className={inputClass}
                placeholder="you@email.com"
              />
            </div>
            <div className="grid gap-1.5">
              <label className="text-sm font-medium text-[#536057]" htmlFor="checkout-phone">
                Phone
              </label>
              <input
                id="checkout-phone"
                name="phone"
                type="tel"
                required
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                pattern={phonePattern}
                inputMode="tel"
                className={inputClass}
                placeholder="+1 555 123 4567"
              />
            </div>
            <CheckoutAddressFields kind="shipping" address={deliveryAddress} onChange={setDeliveryAddress} inputClass={inputClass} />
            <div className="grid gap-1.5">
              <label className="text-sm font-medium text-[#536057]" htmlFor="checkout-area">
                Delivery area
              </label>
              <select
                id="checkout-area"
                name="deliveryArea"
                value={deliveryArea}
                onChange={(event) => setDeliveryArea(event.target.value)}
                className={inputClass}
              >
                <option value="orange-county">Orange County, CA</option>
                <option value="other">Outside Orange County</option>
              </select>
              {!isEligible && (
                <p className="text-sm text-orange-700">We can only fulfill orders within Orange County.</p>
              )}
            </div>
          </div>

          {online && !checkingPayment && (
            <>
              <div className="mt-4 grid gap-4">
                <label className="flex items-start gap-2 text-sm font-medium text-[#536057]">
                  <input
                    type="checkbox"
                    name="sameBillingAddress"
                    checked={sameBillingAddress}
                    onChange={(event) => setSameBillingAddress(event.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#6f42c1]"
                  />
                  Billing address is the same as delivery
                </label>
                {!sameBillingAddress && (
                  <CheckoutAddressFields kind="billing" address={billingAddress} onChange={setBillingAddress} inputClass={inputClass} />
                )}
              </div>
              <PayKingsCardFields ref={cardFields} tokenizationKey={online.tokenizationKey} testMode={testMode} onReady={setCardReady} />
            </>
          )}

          {error && (
            <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}
        </div>

        <div className="border-t border-[#dfe5df] bg-[#fffefa] px-6 py-5">
          <button
            type="submit"
            disabled={isSubmitting || (!checkingPayment && (
              paymentUnavailable || blocked || !isEligible || !meetsMinimumOrder || Boolean(online && !cardReady)
            ))}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#17201b] px-6 py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#33423a] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {isSubmitting ? (
              <>
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                {online || paymentAttempt ? "Checking payment…" : "Placing order…"}
              </>
            ) : checkingPayment ? (
              "Check payment status"
            ) : !meetsMinimumOrder ? (
              itemsToMinimum === null ? "Checkout settings unavailable" : additionalItemsMessage(itemsToMinimum)
            ) : online ? (
              <>{testMode ? "PayKings test payment" : "Pay with card"} · {currency.format(checkoutTotal.totalCents / 100)}</>
            ) : (
              <>Place order · {currency.format(total)}</>
            )}
          </button>
        </div>
      </form>
    </div>
  )
}
