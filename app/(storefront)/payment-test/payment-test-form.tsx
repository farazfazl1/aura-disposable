"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import CheckoutAddressFields from "@/components/cart/CheckoutAddressFields"
import PayKingsCardFields, { type PayKingsCardHandle } from "@/components/cart/PayKingsCardFields"
import { checkoutAddressSchema, type CheckoutAddress } from "@/lib/checkout-address"
import type { PayKingsPaymentTest } from "@/lib/paykings-checkout"

const endpoint = "/api/checkout/paykings/payment-test"
const inputClass = "w-full rounded-xl border border-[#cbd6cd] bg-[#f7f6f2] px-4 py-3 text-[#17201b] focus:ring-2 focus:ring-[#6f42c1]/20"
const buttonClass = "w-full rounded-full bg-[#17201b] px-6 py-3 font-semibold text-white hover:bg-[#33423a] disabled:opacity-50"

async function requestPaymentTest(token: string, body?: object, signal?: AbortSignal): Promise<PayKingsPaymentTest> {
  const response = await fetch(endpoint, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body && JSON.stringify(body),
    cache: "no-store",
    redirect: "error",
    signal,
  })
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new Error(data?.error ?? "Payment status is temporarily unavailable.")
  }
  return response.json()
}

export default function PaymentTestForm() {
  const [token, setToken] = useState("")
  const [payment, setPayment] = useState<PayKingsPaymentTest | null>(null)
  const [billingAddress, setBillingAddress] = useState<CheckoutAddress>({ street: "", city: "", state: "", zipCode: "" })
  const [error, setError] = useState("")
  const [isLoading, setIsLoading] = useState(true)
  const [isBusy, setIsBusy] = useState(false)
  const [needsStatus, setNeedsStatus] = useState(false)
  const [cardReady, setCardReady] = useState(false)
  const card = useRef<PayKingsCardHandle>(null)
  const busy = useRef(false)

  useEffect(() => {
    const linkToken = window.location.hash.slice(1)
    if (!/^[A-Za-z0-9_-]{43}$/.test(linkToken)) {
      setError("Open the full payment link from Aura.")
      setIsLoading(false)
      return
    }
    const controller = new AbortController()
    setToken(linkToken)
    void (async () => {
      try {
        const status = await requestPaymentTest(linkToken, undefined, controller.signal)
        if (!controller.signal.aborted) setPayment(status)
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Unable to open the payment link.")
      } finally {
        if (!controller.signal.aborted) setIsLoading(false)
      }
    })()
    return () => controller.abort()
  }, [])

  const checkStatus = async () => {
    if (!token || busy.current) return
    busy.current = true
    setIsBusy(true)
    setError("")
    try {
      setPayment(await requestPaymentTest(token))
      setNeedsStatus(false)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to check the payment status.")
    } finally {
      busy.current = false
      setIsBusy(false)
    }
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy.current || needsStatus || payment?.status !== "ready") return
    const address = checkoutAddressSchema.safeParse(billingAddress)
    if (!address.success) {
      setError("Enter the billing street, city, state, and ZIP code.")
      return
    }

    const fields = new FormData(event.currentTarget)
    busy.current = true
    setIsBusy(true)
    setError("")
    let sent = false
    try {
      const cardToken = await card.current?.requestToken()
      if (!cardToken) throw new Error("The card fields are still loading.")
      sent = true
      setPayment(await requestPaymentTest(token, {
        paymentToken: cardToken,
        expectedAmountCents: payment.amountCents,
        name: fields.get("name"),
        email: fields.get("email"),
        billingAddress: address.data,
      }))
    } catch (failure) {
      if (sent) setNeedsStatus(true)
      setError(failure instanceof Error ? failure.message : "Unable to confirm the payment.")
    } finally {
      busy.current = false
      setIsBusy(false)
    }
  }

  if (isLoading) return <p role="status" className="text-[#536057]">Opening the payment link…</p>

  const waiting = payment?.status === "processing" || payment?.status === "unknown"
  return (
    <div className="space-y-4 rounded-3xl border border-[#dfe5df] bg-white p-5 shadow-sm sm:p-8">
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {payment?.status === "ready" && !needsStatus && (
        <form className="space-y-5" onSubmit={submit}>
          <label className="grid gap-1.5 text-sm font-medium text-[#536057]">
            Full name
            <input name="name" autoComplete="name" maxLength={120} required className={inputClass} />
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-[#536057]">
            Email
            <input name="email" type="email" autoComplete="email" maxLength={254} required className={inputClass} />
          </label>
          <CheckoutAddressFields kind="billing" address={billingAddress} onChange={setBillingAddress} inputClass={inputClass} />
          <PayKingsCardFields ref={card} tokenizationKey={payment.tokenizationKey} testMode={false} onReady={setCardReady} />
          <button type="submit" disabled={!cardReady || isBusy} className={buttonClass}>
            {isBusy ? "Submitting payment…" : "Pay $1.00 USD"}
          </button>
        </form>
      )}
      {payment && payment.status !== "ready" && (
        <div className="space-y-2" role="status">
          <p className="font-semibold text-[#17201b]">
            {payment.status === "approved" ? "Payment confirmed" : waiting ? "Awaiting confirmation" : "Payment did not complete"}
          </p>
          <p className="break-all text-sm text-[#536057]">Order {payment.orderId}</p>
          {(payment.status === "declined" || payment.status === "failed") && (
            <p className="text-sm text-[#536057]">Ask Aura for a fresh payment test link.</p>
          )}
        </div>
      )}
      {(waiting || needsStatus) && (
        <button type="button" className={buttonClass} onClick={checkStatus} disabled={isBusy}>
          {isBusy ? "Checking…" : "Check payment status"}
        </button>
      )}
    </div>
  )
}
