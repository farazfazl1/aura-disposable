"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { z } from "zod"
import { checkoutAddressSchema } from "@/lib/checkout-address"
import { supabase } from "@/lib/supabase-browser"

type RequestStatus = "pending" | "out_for_delivery" | "delivered"

type PurchaseRequest = {
  id: string
  product_name: string
  delivery_area: string
  name: string
  email: string
  phone: string
  address: string
  created_at: string
  status: RequestStatus | null
  delivery_note: string | null
  quantity: number | null
  paykings_order_id?: string | null
  paykings_transaction_id?: string | null
}

const basketNoteSchema = z.object({
  kind: z.literal("basket_order"),
  paymentTest: z.boolean().optional(),
  subtotal: z.number().finite(),
  volumeSubtotal: z.number().finite().optional().catch(undefined),
  permanentDiscount: z.number().finite().optional().catch(undefined),
  discountPercent: z.number().finite().optional().catch(undefined),
  shipping: z.number().finite().optional().catch(undefined),
  tax: z.number().finite().optional().catch(undefined),
  deliveryAddress: checkoutAddressSchema.optional().catch(undefined),
  items: z.array(z.object({
    name: z.string(),
    format: z.string(),
    color: z.string().optional().catch(undefined),
    quantity: z.number().finite(),
    lineTotal: z.number().finite(),
  })),
})

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
})

function parseBasketNote(note: string | null) {
  if (!note) return null
  try {
    const parsed = basketNoteSchema.safeParse(JSON.parse(note))
    return parsed.success ? parsed.data : null
  } catch {
    // Older purchase requests store a plain-text note.
    return null
  }
}

const AdminPage = () => {
  const router = useRouter()
  const [auth, setAuth] = useState<{ userId: string | null; denied: boolean } | null>(null)
  const [feed, setFeed] = useState<{ userId: string; requests: PurchaseRequest[]; error?: string } | null>(null)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [authError, setAuthError] = useState("")
  const [isSigningIn, setIsSigningIn] = useState(false)
  const [actionError, setActionError] = useState("")
  const [changingRequest, setChangingRequest] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const userId = auth?.userId
  const currentFeed = feed?.userId === userId ? feed : null
  const requests = currentFeed?.requests ?? []
  const perPage = 5
  const totalPages = Math.max(1, Math.ceil(requests.length / perPage))

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user
      const adminId = user?.app_metadata.role === "admin" ? user.id : null
      setAuth({ userId: adminId, denied: Boolean(user && !adminId) })
      if (!adminId) {
        setFeed(null)
        setActionError("")
        setCurrentPage(1)
      }
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!userId) return

    const refreshVisibleOrders = () => {
      if (document.visibilityState === "visible") setRefreshVersion((version) => version + 1)
    }
    const interval = window.setInterval(refreshVisibleOrders, 30_000)
    document.addEventListener("visibilitychange", refreshVisibleOrders)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener("visibilitychange", refreshVisibleOrders)
    }
  }, [userId])

  useEffect(() => {
    if (!userId) return
    const controller = new AbortController()
    void (async () => {
      const { data, error } = await supabase
        .from("purchase_requests")
        .select("id, product_name, delivery_area, name, email, phone, address, created_at, status, delivery_note, quantity, paykings_order_id, paykings_transaction_id")
        .order("created_at", { ascending: false })
        .abortSignal(controller.signal)
      if (controller.signal.aborted) return
      setFeed({ userId, requests: data ?? [], error: error ? "Unable to load purchase requests. Try refreshing." : undefined })
    })()
    return () => controller.abort()
  }, [userId, refreshVersion])

  useEffect(() => {
    setCurrentPage((prev) => Math.min(prev, totalPages))
  }, [totalPages])

  const changeRequest = async (id: string, action: RequestStatus | "remove") => {
    if (!userId || changingRequest) return
    if (action === "remove" && !window.confirm("Remove this purchase request?")) return
    setActionError("")
    setChangingRequest(true)
    try {
      const table = supabase.from("purchase_requests")
      const mutation = action === "remove" ? table.delete() : table.update({ status: action })
      const { data, error } = await mutation.eq("id", id).select("id").maybeSingle()
      if (error || !data) {
        setActionError(action === "remove" ? "Unable to remove this request." : "Unable to update this request's status.")
      }
      setRefreshVersion((version) => version + 1)
    } finally {
      setChangingRequest(false)
    }
  }

  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSigningIn) return
    setAuthError("")
    setIsSigningIn(true)
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) {
        setAuthError(error.message || "Invalid email or password.")
      } else {
        setPassword("")
      }
    } finally {
      setIsSigningIn(false)
    }
  }

  const handleLogout = async () => {
    setActionError("")
    const { error } = await supabase.auth.signOut({ scope: "local" })
    if (error) {
      setActionError("Unable to sign out. Try again.")
      return
    }
    setEmail("")
    setPassword("")
  }

  if (!auth) {
    return (
      <main className="aura-page min-h-screen px-4 py-20 text-center">
        <p role="status" className="text-[#657068]">Checking your session…</p>
      </main>
    )
  }

  if (!userId) {
    return (
      <main className="aura-page min-h-screen px-4 py-20">
        <div className="max-w-md mx-auto space-y-6">
          <div className="space-y-2 text-center">
            <h1 className="text-3xl font-bold">Admin Login</h1>
            <p className="text-[#657068]">Sign in to view purchase requests.</p>
          </div>
          <form className="space-y-4 rounded-3xl border border-[#dfe5df] bg-white p-8" onSubmit={handleLogin}>
            <div className="grid gap-2">
              <label className="text-sm text-[#536057]" htmlFor="admin-email">
                Email
              </label>
              <input
                id="admin-email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="w-full rounded-xl border border-[#cbd6cd] bg-[#f7f6f2] px-4 py-3 text-[#17201b] placeholder:text-[#98a39b] focus:outline-none focus:ring-2 focus:ring-[#6f42c1]/20"
                placeholder="admin@aura.com"
              />
            </div>
            <div className="grid gap-2">
              <label className="text-sm text-[#536057]" htmlFor="admin-password">
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-xl border border-[#cbd6cd] bg-[#f7f6f2] px-4 py-3 text-[#17201b] placeholder:text-[#98a39b] focus:outline-none focus:ring-2 focus:ring-[#6f42c1]/20"
                placeholder="••••••••"
              />
            </div>
            {(authError || auth.denied) && (
              <p role="alert" className="text-sm text-red-700">
                {authError || "This account does not have access to Aura orders."}
              </p>
            )}
            <button
              type="submit"
              disabled={isSigningIn}
              className="w-full rounded-full bg-[#17201b] px-6 py-3 font-semibold text-white transition-colors hover:bg-[#33423a] disabled:opacity-50"
            >
              {isSigningIn ? "Signing in…" : "Sign In"}
            </button>
            <button
              type="button"
              onClick={() => router.push("/")}
              className="w-full rounded-full border border-[#bcc8be] px-6 py-3 text-sm font-semibold text-[#46554c] transition-colors hover:bg-[#eef1ea]"
            >
              Back to Home
            </button>
          </form>
        </div>
      </main>
    )
  }

  const startIndex = (currentPage - 1) * perPage
  const visibleRequests = requests.slice(startIndex, startIndex + perPage)

  return (
    <main className="aura-page min-h-screen px-4 py-20">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="space-y-2">
          <h1 className="text-4xl font-bold">Purchase Requests</h1>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={() => setRefreshVersion((version) => version + 1)}
            className="rounded-full border border-[#bcc8be] px-5 py-2 text-sm font-semibold text-[#46554c] hover:bg-[#eef1ea]"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-full border border-[#bcc8be] px-5 py-2 text-sm font-semibold text-[#46554c] hover:bg-[#eef1ea]"
          >
            Sign Out
          </button>
        </div>
        {actionError && <p role="alert" className="text-sm text-red-700">{actionError}</p>}
        {!currentFeed ? (
          <p role="status" className="text-[#657068]">Loading purchase requests…</p>
        ) : currentFeed.error ? (
          <p role="alert" className="text-red-700">{currentFeed.error}</p>
        ) : requests.length === 0 ? (
          <div className="rounded-3xl border border-[#dfe5df] bg-white p-10 text-center text-[#657068]">
            No purchase requests yet.
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-2">
              {visibleRequests.map((request) => {
                const basket = parseBasketNote(request.delivery_note)
                const deliveryAddress = basket?.deliveryAddress
                const paymentTest = basket?.paymentTest === true && Boolean(request.paykings_transaction_id)
                return (
              <div key={request.id} className="rounded-3xl border border-[#dfe5df] bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs uppercase tracking-[0.25em] text-[#657068]">
                        {paymentTest ? "Live payment test" : basket ? "Basket Order" : "Product"}
                      </p>
                      <p className="text-xl font-semibold">{request.product_name}</p>
                      {request.paykings_transaction_id ? (
                        <div className="mt-2 grid gap-1">
                          <span className="w-fit rounded bg-green-50 px-2 py-1 text-xs font-semibold text-green-800">Paid via PayKings</span>
                          <span className="text-xs text-[#657068]">Transaction {request.paykings_transaction_id}</span>
                          {request.paykings_order_id && (
                            <span className="break-all text-xs text-[#657068]">{request.paykings_order_id}</span>
                          )}
                        </div>
                      ) : (
                        <span className="mt-2 inline-block rounded bg-[#eef1ea] px-2 py-1 text-xs font-semibold text-[#46554c]">Pay on delivery</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {!paymentTest && (
                        <select
                          aria-label="Order status"
                          value={request.status ?? "pending"}
                          disabled={changingRequest}
                          onChange={(e) => changeRequest(request.id, e.target.value as RequestStatus)}
                          className={`rounded-full border px-3 py-1 text-xs font-semibold focus:outline-none ${
                            request.status === "delivered"
                              ? "border-green-200 bg-green-50 text-green-700"
                              : request.status === "out_for_delivery"
                              ? "border-yellow-200 bg-yellow-50 text-yellow-700"
                              : "border-[#dfe5df] bg-[#eef1ea] text-[#536057]"
                          }`}
                        >
                          <option value="pending">Pending</option>
                          <option value="out_for_delivery">Out for Delivery</option>
                          <option value="delivered">Delivered</option>
                        </select>
                      )}
                      <button
                        type="button"
                        disabled={changingRequest}
                        onClick={() => changeRequest(request.id, "remove")}
                        className="rounded-full border border-red-200 bg-red-50 px-4 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                <div className="mt-4 grid gap-3 text-sm text-[#536057]">
                  <div className="grid gap-1">
                    <span className="text-[#657068]">Name</span>
                    <span>{request.name}</span>
                  </div>
                  {basket ? (
                    <div className="grid gap-1">
                      <span className="text-[#657068]">Order Items</span>
                      <ul className="space-y-1">
                        {basket.items.map((line, index) => (
                          <li key={index} className="flex justify-between gap-3">
                            <span>
                              {line.quantity}× {line.name} ({line.format}
                              {line.color ? ` · ${line.color}` : ""})
                            </span>
                            <span className="font-semibold text-[#17201b]">{currency.format(line.lineTotal)}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-2 grid w-fit gap-1 rounded border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
                        {typeof basket.volumeSubtotal === "number" && (
                          <span>Volume subtotal: {currency.format(basket.volumeSubtotal)}</span>
                        )}
                        {typeof basket.permanentDiscount === "number" && (
                          <span>
                            Permanent {basket.discountPercent ?? 30}% discount: −{currency.format(basket.permanentDiscount)}
                          </span>
                        )}
                        {typeof basket.shipping === "number" && basket.shipping > 0 && (
                          <span>Delivery: {currency.format(basket.shipping)}</span>
                        )}
                        {!paymentTest && basket.shipping === 0 && (request.status === "pending" || !request.status) && (
                          <span>Arrange delivery with the customer.</span>
                        )}
                        {typeof basket.tax === "number" && basket.tax > 0 && (
                          <span>Sales tax: {currency.format(basket.tax)}</span>
                        )}
                        <span className="font-bold">Total: {currency.format(basket.subtotal)}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="grid gap-1">
                      <span className="text-[#657068]">Order Details</span>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-[#eef1ea] px-2 py-1 text-sm font-medium text-[#46554c]">
                          Qty: {request.quantity ?? 5}
                        </span>
                        <span className="rounded border border-green-200 bg-green-50 px-2 py-1 text-sm font-bold text-green-700">
                          Total: ${200 + (Math.max(request.quantity ?? 5, 5) - 5) * 35}
                        </span>
                      </div>
                    </div>
                  )}
                  <div className="grid gap-1">
                    <span className="text-[#657068]">Email</span>
                    <a className="underline decoration-[#9aa79d]" href={`mailto:${request.email}`}>
                      {request.email}
                    </a>
                  </div>
                  {request.phone && (
                    <div className="grid gap-1">
                      <span className="text-[#657068]">Phone</span>
                      <a className="underline decoration-[#9aa79d]" href={`tel:${request.phone}`}>
                        {request.phone}
                      </a>
                    </div>
                  )}
                  <div className="grid gap-1">
                    <span className="text-[#657068]">{paymentTest ? deliveryAddress ? "Checkout Address" : "Billing Address" : "Delivery Address"}</span>
                    <div className="space-y-2">
                      {deliveryAddress ? (
                        <dl className="grid grid-cols-[auto_1fr] gap-x-3">
                          <dt>Street</dt><dd>{deliveryAddress.street}</dd>
                          <dt>City</dt><dd>{deliveryAddress.city}</dd>
                          <dt>State</dt><dd>{deliveryAddress.state}</dd>
                          <dt>ZIP Code</dt><dd>{deliveryAddress.zipCode}</dd>
                        </dl>
                      ) : (
                        <span>{request.address}</span>
                      )}
                      {!paymentTest && <div className="flex flex-wrap gap-2">
                        <a
                          className="rounded-full border border-[#bcc8be] px-3 py-1 text-xs font-semibold text-[#46554c] hover:bg-[#eef1ea]"
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                            request.address
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Open in Maps
                        </a>
                        <button
                          type="button"
                          onClick={() => navigator.clipboard.writeText(request.address)}
                          className="rounded-full border border-[#bcc8be] px-3 py-1 text-xs font-semibold text-[#46554c] hover:bg-[#eef1ea]"
                        >
                          Copy Address
                        </button>
                      </div>}
                    </div>
                  </div>
                  {!paymentTest && (
                    <div className="grid gap-1">
                      <span className="text-[#657068]">Delivery Area</span>
                      <span>{request.delivery_area}</span>
                    </div>
                  )}
                  <div className="grid gap-1">
                    <span className="text-[#657068]">Submitted</span>
                    <span>{new Date(request.created_at).toLocaleString()}</span>
                  </div>
                </div>
              </div>
              )
            })}
            </div>
            <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
              <span className="text-sm text-[#657068]">
                Page {currentPage} of {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                  disabled={currentPage === 1}
                  className="rounded-full border border-[#bcc8be] px-4 py-2 text-sm font-semibold text-[#46554c] hover:bg-[#eef1ea] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                  disabled={currentPage === totalPages}
                  className="rounded-full border border-[#bcc8be] px-4 py-2 text-sm font-semibold text-[#46554c] hover:bg-[#eef1ea] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}

export default AdminPage
