"use client"

import Script from "next/script"
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react"

type CollectField = { selector: string; title: string; placeholder: string }

type CollectJs = {
  configure: (options: {
    variant: "inline"
    paymentSelector: string
    fields: Record<string, CollectField>
    customCss: Record<string, string>
    fieldsAvailableCallback: () => void
    validationCallback: (field: string, valid: boolean, message: string) => void
    callback: (result: { token?: string }) => void
  }) => void
  startPaymentRequest: () => void
}

type TokenRequest = {
  resolve: (token: string) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

export type PayKingsCardHandle = { requestToken: () => Promise<string> }

type PayKingsCardFieldsProps = {
  tokenizationKey: string
  testMode: boolean
  onReady: (ready: boolean) => void
}

const fieldClass = "h-11 overflow-hidden rounded-xl border border-[#cbd6cd] bg-[#f7f6f2] px-3"

function getCollectJs() {
  return (window as Window & { CollectJS?: CollectJs }).CollectJS
}

const PayKingsCardFields = forwardRef<PayKingsCardHandle, PayKingsCardFieldsProps>(
  function PayKingsCardFields({ tokenizationKey, testMode, onReady }, ref) {
    const pending = useRef<TokenRequest | null>(null)
    const [ready, setReady] = useState(false)
    const [error, setError] = useState("")

    useEffect(() => {
      onReady(false)
      return () => {
        const request = pending.current
        if (request) {
          clearTimeout(request.timer)
          request.reject(new Error("Checkout was closed."))
          pending.current = null
        }
      }
    }, [onReady])

    useEffect(() => {
      if (ready) return
      const timer = setTimeout(() => {
        setError("The payment fields are taking too long to load. Reopen checkout to try again.")
      }, 15_000)
      return () => clearTimeout(timer)
    }, [ready])

    const finishTokenRequest = useCallback((token?: string, message = "Check your card details and try again.") => {
      const request = pending.current
      if (!request) return
      pending.current = null
      clearTimeout(request.timer)
      if (token) request.resolve(token)
      else request.reject(new Error(message))
    }, [])

    useImperativeHandle(ref, () => ({
      requestToken() {
        const collect = getCollectJs()
        if (!collect || !ready || pending.current) {
          return Promise.reject(new Error("The card fields are not ready."))
        }
        return new Promise<string>((resolve, reject) => {
          const timer = setTimeout(() => finishTokenRequest(), 12_000)
          pending.current = { resolve, reject, timer }
          try {
            collect.startPaymentRequest()
          } catch {
            finishTokenRequest(undefined, "PayKings could not read the card fields. Try again.")
          }
        })
      },
    }), [finishTokenRequest, ready])

    function configureFields() {
      const collect = getCollectJs()
      if (!collect) {
        setError("The PayKings card fields could not be loaded.")
        return
      }
      try {
        collect.configure({
          variant: "inline",
          // The Aura form starts tokenization after it validates the delivery details.
          paymentSelector: "#aura-paykings-automatic-submit",
          fields: {
            ccnumber: { selector: "#aura-payment-card", title: "Card number", placeholder: "1234 5678 9012 3456" },
            ccexp: { selector: "#aura-payment-expiry", title: "Expiration", placeholder: "MM / YY" },
            cvv: { selector: "#aura-payment-cvv", title: "Security code", placeholder: "123" },
          },
          customCss: {
            "background-color": "#f7f6f2",
            "font-size": "15px",
            "font-family": "system-ui, sans-serif",
            color: "#17201b",
            width: "100%",
            height: "42px",
            border: "0",
          },
          fieldsAvailableCallback() {
            setReady(true)
            onReady(true)
          },
          validationCallback(_field, valid, message) {
            if (!valid) finishTokenRequest(undefined, message || undefined)
          },
          callback(result) {
            finishTokenRequest(result.token)
          },
        })
      } catch {
        setError("The PayKings card fields could not be loaded.")
      }
    }

    return (
      <fieldset className="mt-4 rounded-2xl border border-[#dfe5df] bg-[#fffefa] px-4 pb-4">
        <legend className="px-1 text-sm font-bold text-[#17201b]">{testMode ? "PayKings test card" : "Card details"}</legend>
        <Script
          src="https://paykings.transactiongateway.com/token/Collect.js"
          data-tokenization-key={tokenizationKey}
          strategy="afterInteractive"
          onReady={configureFields}
          onError={() => setError("The PayKings card fields could not be loaded.")}
        />
        <div className="mb-3 grid gap-1">
          <div className="text-sm font-medium text-[#536057]">Card number</div>
          <div id="aura-payment-card" className={fieldClass} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1">
            <div className="text-sm font-medium text-[#536057]">Expiration</div>
            <div id="aura-payment-expiry" className={fieldClass} />
          </div>
          <div className="grid gap-1">
            <div className="text-sm font-medium text-[#536057]">Security code</div>
            <div id="aura-payment-cvv" className={fieldClass} />
          </div>
        </div>
        {!ready && !error && <p className="mt-3 text-xs text-[#536057]" role="status">Loading secure card fields…</p>}
        {!ready && error && <p className="mt-3 text-xs text-red-700" role="alert">{error}</p>}
      </fieldset>
    )
  },
)

export default PayKingsCardFields
