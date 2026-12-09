"use client"

import { useState } from "react"
import { CreditCard, Loader2, RotateCcw } from "lucide-react"
import { useCart } from "@/components/cart/CartProvider"
import { MINIMUM_ORDER_TOTAL } from "@/lib/pricing"

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
})

const ENDPOINT = "https://karatsdiamond.shop/api/aura-test"

type Receipt = {
  outcome: "approved" | "declined" | "failed" | "unknown"
  orderId: string
  amountCents: number
  transactionId: string | null
  responseCode: string | null
}

const outcomeTitle: Record<Receipt["outcome"], string> = {
  approved: "Test payment approved",
  declined: "Test payment declined",
  failed: "PayKings rejected the test",
  unknown: "Payment result unconfirmed",
}

export default function PayKingsTestPanel() {
  const { items, total } = useCart()
  const [running, setRunning] = useState(false)
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [error, setError] = useState("")
  const eligible = items.length > 0 && total >= MINIMUM_ORDER_TOTAL
  const shortfall = Math.max(0, MINIMUM_ORDER_TOTAL - total)

  async function runTest() {
    if (running || !eligible) return
    setRunning(true)
    setError("")
    setReceipt(null)
    try {
      const response = await fetch(ENDPOINT, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json", "X-Aura-Test": "1" },
        body: JSON.stringify({
          items: items.map((item) => ({ productId: item.slug, quantity: item.quantity })),
          expectedTotalCents: Math.round(total * 100),
        }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(data && typeof data.error === "string" ? data.error : "The test gateway could not be reached.")
      }
      setReceipt(data as Receipt)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The test gateway could not be reached.")
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="mb-4 rounded-2xl border border-[#c9b4e8] bg-[#17201b] p-4 text-white shadow-[0_14px_40px_rgba(23,32,27,0.18)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#d9c8f3]">PayKings test</p>
          <p className="mt-1 text-sm font-bold">Card gateway test</p>
        </div>
        <span className="rounded-full border border-white/15 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.14em] text-white/60">
          Test mode
        </span>
      </div>
      <p className="mt-2 text-xs leading-5 text-white/60">
        Uses the gateway&apos;s test Visa ending in 1111. No money is collected and no order is placed.
      </p>

      <button
        type="button"
        onClick={runTest}
        disabled={running || !eligible}
        className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-4 py-2.5 text-xs font-black uppercase tracking-[0.08em] text-[#17201b] transition-colors hover:bg-[#7fd6b8] disabled:cursor-not-allowed disabled:bg-white/20 disabled:text-white/50"
      >
        {running ? (
          <>
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            Contacting PayKings…
          </>
        ) : (
          <>
            <CreditCard size={14} aria-hidden="true" />
            Run test · {currency.format(total)}
          </>
        )}
      </button>

      {!eligible && (
        <p className="mt-2 text-[11px] leading-5 text-white/45">
          Add {currency.format(shortfall)} more to reach the {currency.format(MINIMUM_ORDER_TOTAL)} test minimum.
        </p>
      )}

      {error && (
        <div className="mt-3 rounded-xl border border-red-300/30 bg-red-500/10 px-3 py-2 text-[11px] leading-5 text-red-100" role="alert">
          {error}
        </div>
      )}

      {receipt && (
        <div
          className={`mt-3 rounded-xl border p-3 ${
            receipt.outcome === "approved"
              ? "border-[#7fd6b8]/30 bg-[#087f5b]/20"
              : "border-[#e6c970]/30 bg-[#a16207]/15"
          }`}
          role="status"
          aria-live="polite"
        >
          <p className={`text-sm font-black ${receipt.outcome === "approved" ? "text-[#7fd6b8]" : "text-[#f5d79a]"}`}>
            {outcomeTitle[receipt.outcome] ?? outcomeTitle.unknown}
          </p>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11px]">
            <dt className="text-white/50">Reference</dt>
            <dd className="font-semibold break-all">{receipt.orderId}</dd>
            <dt className="text-white/50">Amount</dt>
            <dd className="font-semibold">{currency.format(receipt.amountCents / 100)}</dd>
            {receipt.transactionId && (
              <>
                <dt className="text-white/50">Transaction</dt>
                <dd className="font-semibold">{receipt.transactionId}</dd>
              </>
            )}
            {receipt.responseCode && (
              <>
                <dt className="text-white/50">Gateway</dt>
                <dd className="font-semibold">{receipt.responseCode}</dd>
              </>
            )}
          </dl>
          <p className="mt-2 text-[10px] leading-4 text-white/45">
            Test mode only. No money was collected and no order was placed.
          </p>
          <button
            type="button"
            onClick={() => {
              setReceipt(null)
              setError("")
            }}
            className="mt-2 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-white/60 underline underline-offset-4 hover:text-white"
          >
            <RotateCcw size={11} aria-hidden="true" />
            Reset test
          </button>
        </div>
      )}
    </div>
  )
}
