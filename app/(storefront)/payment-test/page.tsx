import type { Metadata } from "next"
import PaymentTestForm from "./payment-test-form"

export const metadata: Metadata = {
  title: "Payment verification | Aura",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
}

export default function PaymentTestPage() {
  return (
    <main className="aura-page min-h-screen px-4 py-12 sm:py-20">
      <section className="mx-auto max-w-lg space-y-6" aria-labelledby="payment-test-title">
        <header className="space-y-2">
          <h1 id="payment-test-title" className="text-3xl font-bold text-[#17201b] sm:text-4xl">Payment verification</h1>
          <p className="text-[#536057]">This checkout charges $1.00 USD to verify live PayKings payments.</p>
        </header>
        <PaymentTestForm />
      </section>
    </main>
  )
}
