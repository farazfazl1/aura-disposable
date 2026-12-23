"use client"

import { useEffect, useState, type MouseEvent } from "react"
import { ChevronLeft, ChevronRight, Copy, ExternalLink, Eye, RefreshCw, Search, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { useToast } from "@/hooks/use-toast"
import { adminRequest, useAdminQuery, useVisibleRefresh } from "@/components/admin/admin-api"
import { currency, DeliveryBadge, deliveryLabels, deliveryStatusColors, EmptyState, ErrorState, LoadingState, PageHeading, PaymentBadge, shortDate } from "@/components/admin/admin-ui"
import { deliveryStatuses, isPaymentTestOrder, ORDER_PAGE_SIZE, orderTotal, parseBasketNote, type DeliveryStatus, type OrderFilter, type OrderPage, type PurchaseRequest } from "@/lib/admin-orders"
import { formatCheckoutAddress } from "@/lib/checkout-address"
import { cn } from "@/lib/utils"

function OrderStatusSelect({ order, update, busy, className }: { order: PurchaseRequest; update: (status: DeliveryStatus) => void; busy: boolean; className?: string }) {
  if (isPaymentTestOrder(order)) return <DeliveryBadge order={order} />
  const status = order.status ?? "pending"
  return <Select disabled={busy} value={status} onValueChange={(value) => update(value as DeliveryStatus)}>
    <SelectTrigger aria-label={`Delivery status for ${order.name}`} className={cn("h-9 w-[154px] border-transparent text-xs font-medium", deliveryStatusColors[status], className)}><SelectValue /></SelectTrigger>
    <SelectContent className="aura-admin-select">
      {deliveryStatuses.map((status) => <SelectItem key={status} value={status}>{deliveryLabels[status]}</SelectItem>)}
    </SelectContent>
  </Select>
}

function OrderDetails({ order, close, update, busy }: { order: PurchaseRequest; close: () => void; update: (status: DeliveryStatus) => void; busy: boolean }) {
  const { toast } = useToast()
  const basket = parseBasketNote(order.delivery_note)
  const discountPercent = basket?.discountPercent ?? (basket?.items.every((item) => item.discountPercent === undefined) ? 30 : undefined)
  const deliveryAddress = basket?.deliveryAddress
  const paymentTest = isPaymentTestOrder(order)
  const address = order.address || (deliveryAddress ? formatCheckoutAddress(deliveryAddress) : "")
  const addressLabel = paymentTest ? (deliveryAddress ? "Checkout address" : "Billing address") : "Delivery address"
  const copyAddress = async (event: MouseEvent<HTMLButtonElement>) => {
    const button = event.currentTarget
    try {
      await navigator.clipboard.writeText(address)
      toast({ title: "Address copied" })
      return
    } catch {
      // Some browser contexts deny the Clipboard API despite a direct user gesture.
    }

    const field = document.createElement("textarea")
    field.value = address
    field.readOnly = true
    field.style.cssText = "position:fixed;left:0;top:0;opacity:0;pointer-events:none;"
    // Keep focus inside the modal while selecting the address for the browser's copy command.
    const container = button.closest('[role="dialog"]') ?? document.body
    container.appendChild(field)
    let copied = false
    try {
      field.focus({ preventScroll: true })
      field.select()
      copied = document.execCommand("copy")
    } catch {
      copied = false
    } finally {
      field.remove()
      button.focus({ preventScroll: true })
    }
    toast(copied ? { title: "Address copied" } : { title: "Unable to copy the address", description: "Select the address text to copy it manually.", variant: "destructive" })
  }
  return <Dialog open onOpenChange={(open) => { if (!open) close() }}>
    <DialogContent className="aura-admin-dialog max-h-[90svh] w-[calc(100%-24px)] max-w-[700px] overflow-y-auto rounded-xl max-sm:gap-3 max-sm:p-4">
      <DialogHeader className="pr-9 text-left sm:pr-5">
        <DialogTitle>{paymentTest ? "Live payment test" : basket ? "Basket order" : "Purchase request"}</DialogTitle>
        <DialogDescription className="break-words">{order.product_name}</DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3"><PaymentBadge order={order} /><DeliveryBadge order={order} /></div>
        <time dateTime={order.created_at} className="text-xs text-muted-foreground">Submitted {new Date(order.created_at).toLocaleString()}</time>
      </div>
      <div className="grid gap-4 rounded-xl border bg-[#f7f8f4] p-4 text-sm sm:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <div>
            <p className="text-xs text-muted-foreground">Customer</p>
            <p className="mt-1 break-words font-semibold">{order.name}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Email</p>
            <a className="mt-1 block break-all underline decoration-[#9aa79d] underline-offset-2" href={`mailto:${order.email}`}>{order.email}</a>
          </div>
          {order.phone && <div>
            <p className="text-xs text-muted-foreground">Phone</p>
            <a className="mt-1 block underline decoration-[#9aa79d] underline-offset-2" href={`tel:${order.phone}`}>{order.phone}</a>
          </div>}
          {!paymentTest && <div>
            <p className="text-xs text-muted-foreground">Delivery area</p>
            <p className="mt-1 font-medium">{order.delivery_area === "orange-county" ? "Orange County, CA" : order.delivery_area || "—"}</p>
          </div>}
        </div>
        <div className="min-w-0 space-y-3">
          <div>
            <p className="text-xs text-muted-foreground">{addressLabel}</p>
            {deliveryAddress ? <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              <dt className="text-muted-foreground">Street</dt><dd className="break-words font-medium">{deliveryAddress.street}</dd>
              <dt className="text-muted-foreground">City</dt><dd>{deliveryAddress.city}</dd>
              <dt className="text-muted-foreground">State</dt><dd>{deliveryAddress.state}</dd>
              <dt className="text-muted-foreground">ZIP code</dt><dd>{deliveryAddress.zipCode}</dd>
            </dl> : <p className="mt-1 break-words font-medium">{address || "—"}</p>}
          </div>
          {!paymentTest && address && <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline" className="h-11 sm:h-9">
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noreferrer"><ExternalLink />Open in Maps</a>
            </Button>
            <Button size="sm" variant="outline" className="h-11 sm:h-9" onClick={copyAddress}><Copy />Copy address</Button>
          </div>}
        </div>
        {order.paykings_transaction_id && <div className="grid gap-3 border-t pt-3 sm:col-span-2 sm:grid-cols-2">
          <div><p className="text-xs text-muted-foreground">PayKings transaction ID</p><p className="mt-1 break-all font-mono text-xs">{order.paykings_transaction_id}</p></div>
          {order.paykings_order_id && <div><p className="text-xs text-muted-foreground">PayKings order ID</p><p className="mt-1 break-all font-mono text-xs">{order.paykings_order_id}</p></div>}
        </div>}
      </div>
      {basket ? <div className="space-y-3">
        <h3 className="font-semibold">Order items</h3>
        <div className="rounded-lg border divide-y">
          {basket.items.map((item, index) => <div key={index} className="flex items-start justify-between gap-4 p-3 text-sm">
            <div className="min-w-0"><p className="break-words font-medium">{item.quantity} × {item.name}</p><p className="text-xs text-muted-foreground">{item.format}{item.color ? ` · ${item.color}` : ""}{item.discountPercent !== undefined && item.discountPercent !== null ? ` · ${item.discountPercent}% off` : ""}</p></div>
            <span className="shrink-0 font-medium tabular-nums">{currency.format(item.lineTotal)}</span>
          </div>)}
        </div>
        <div className="ml-auto space-y-2 text-sm sm:max-w-xs">
          {basket.volumeSubtotal !== undefined && <div className="flex justify-between"><span>Volume subtotal</span><span>{currency.format(basket.volumeSubtotal)}</span></div>}
          {basket.permanentDiscount !== undefined && <div className="flex justify-between text-[#216745]"><span>{discountPercent === undefined ? "Product discounts" : `${discountPercent}% discount`}</span><span>−{currency.format(basket.permanentDiscount)}</span></div>}
          {Boolean(basket.shipping) && <div className="flex justify-between"><span>Delivery</span><span>{currency.format(basket.shipping!)}</span></div>}
          {Boolean(basket.tax) && <div className="flex justify-between"><span>Tax</span><span>{currency.format(basket.tax!)}</span></div>}
          <div className="flex justify-between border-t pt-2 font-semibold"><span>Total</span><span>{currency.format(basket.subtotal)}</span></div>
        </div>
        {!paymentTest && basket.shipping === 0 && (order.status === "pending" || !order.status) && <p className="rounded-lg bg-[#edf3e6] px-3 py-2 text-sm text-[#426139]">Arrange delivery with the customer.</p>}
      </div> : <div className="space-y-3 rounded-lg border p-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="font-semibold">{order.product_name}</p><p className="mt-1 text-muted-foreground">Quantity {order.quantity ?? 5}</p></div>
          <div className="text-right"><p className="text-xs text-muted-foreground">Total</p><p className="font-semibold tabular-nums text-[#216745]">{currency.format(orderTotal(order))}</p></div>
        </div>
        {order.delivery_note && <div className="border-t pt-3"><p className="text-xs text-muted-foreground">Delivery note</p><p className="mt-1 break-words">{order.delivery_note}</p></div>}
      </div>}
      {!paymentTest && <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        <p className="text-sm font-semibold">Delivery status</p>
        <OrderStatusSelect order={order} update={update} busy={busy} className="h-11 w-full sm:h-9 sm:w-[154px]" />
      </div>}
    </DialogContent>
  </Dialog>
}

export default function Orders({ initialStatus }: { initialStatus?: string }) {
  const { toast } = useToast()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState<OrderFilter["status"]>(initialStatus && deliveryStatuses.includes(initialStatus as DeliveryStatus) ? initialStatus as DeliveryStatus : "all")
  const [payment, setPayment] = useState<OrderFilter["payment"]>("all")
  const [detail, setDetail] = useState<string | null>(null)
  const [remove, setRemove] = useState<PurchaseRequest | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState("")
  useEffect(() => {
    const timer = window.setTimeout(() => { setQuery(search.trim()); setPage(1) }, 250)
    return () => window.clearTimeout(timer)
  }, [search])
  const filter = new URLSearchParams({ page: String(page), status, payment, search: query })
  const { data, error, loading, reload, setData } = useAdminQuery<OrderPage>(`/orders?${filter}`)
  useVisibleRefresh(reload)
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / ORDER_PAGE_SIZE))
  useEffect(() => { if (!loading && data && page > pages) setPage(pages) }, [loading, data, page, pages])
  const selected = data?.orders.find((order) => order.id === detail)
  const mutate = async (id: string, action: DeliveryStatus | "remove") => {
    if (busy) return
    setBusy(true); setActionError("")
    try {
      await adminRequest(`/orders/${id}`, { method: "PATCH", body: JSON.stringify({ action }) })
      setData((current) => current && {
        ...current,
        orders: action === "remove" ? current.orders.filter((order) => order.id !== id)
          : current.orders.map((order) => order.id === id ? { ...order, status: action } : order),
      })
      toast({ title: action === "remove" ? "Order removed" : "Delivery status updated" })
      setRemove(null); reload()
    } catch (failure) {
      const message = (failure as Error).message
      setActionError(message)
      toast({ title: "Unable to update order", description: message, variant: "destructive" })
      setRemove(null)
    }
    finally { setBusy(false) }
  }
  return <div className="space-y-4 sm:space-y-6">
    <PageHeading title="Orders" description="Review payments and update delivery status."
      actions={<Button variant="outline" onClick={reload} disabled={loading}><RefreshCw className={loading ? "animate-spin" : ""} />Refresh</Button>} />
    {error && <ErrorState error={error} retry={reload} />}{actionError && <ErrorState error={actionError} />}
    <Card className="overflow-hidden rounded-xl shadow-none">
      <div className="grid grid-cols-1 gap-2 p-3 min-[360px]:grid-cols-2 md:grid-cols-[minmax(0,1fr)_175px_156px] md:items-center md:gap-3 md:p-4">
        <label className="relative min-w-0 min-[360px]:col-span-2 md:col-span-1"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search orders" type="search" className="pl-9" placeholder="Search orders" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <Select value={status} onValueChange={(value) => { setStatus(value as OrderFilter["status"]); setPage(1) }}>
          <SelectTrigger aria-label="Delivery filter" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent className="aura-admin-select"><SelectItem value="all">All deliveries</SelectItem>{deliveryStatuses.map((value) => <SelectItem key={value} value={value}>{deliveryLabels[value]}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={payment} onValueChange={(value) => { setPayment(value as OrderFilter["payment"]); setPage(1) }}>
          <SelectTrigger aria-label="Payment filter" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent className="aura-admin-select"><SelectItem value="all">All payments</SelectItem><SelectItem value="paid">Paid</SelectItem><SelectItem value="manual">On delivery</SelectItem></SelectContent>
        </Select>
      </div>
      {!data && loading ? <LoadingState /> : !data?.orders.length ? <div className="p-4"><EmptyState title="No matching orders" description="Try changing your search or filters." /></div> : <>
        <div className="grid gap-3 border-t bg-[#f7f8f4] p-3 md:grid-cols-2 xl:hidden">
          {data.orders.map((order) => <article key={order.id} className="min-w-0 space-y-3 rounded-xl border bg-white p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div data-private-order className="min-w-0 flex-1">
                <h2 className="break-words text-base font-semibold leading-tight">{order.name}</h2>
                <p className="mt-1 line-clamp-2 break-words text-xs leading-5 text-muted-foreground">{order.product_name}</p>
              </div>
              <span className="shrink-0 text-base font-semibold tabular-nums text-[#17362d]">{currency.format(orderTotal(order))}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <PaymentBadge order={order} />
              <time dateTime={order.created_at} className="text-xs text-muted-foreground">{shortDate(order.created_at)}</time>
            </div>
            <div className="rounded-lg bg-[#f7f8f4] p-2.5">
              {isPaymentTestOrder(order) ? <DeliveryBadge order={order} /> : <>
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">Delivery status</p>
                <OrderStatusSelect order={order} busy={busy} update={(value) => void mutate(order.id, value)} className="h-11 w-full text-sm" />
              </>}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" className="h-11 flex-1" onClick={() => setDetail(order.id)} aria-label={`View order for ${order.name}`}><Eye />Order details</Button>
              <Button variant="ghost" size="icon" className="size-11 shrink-0 text-red-700" disabled={busy} onClick={() => setRemove(order)} aria-label={`Remove order for ${order.name}`}><Trash2 /></Button>
            </div>
          </article>)}
        </div>
        <div className="hidden xl:block">
          <Table>
            <TableHeader><TableRow className="bg-[#f2f5ef] hover:bg-[#f2f5ef]">
              <TableHead className="pl-4">Customer / Order</TableHead><TableHead>Payment</TableHead><TableHead>Delivery</TableHead><TableHead>Date</TableHead><TableHead className="text-right">Total</TableHead><TableHead className="w-[98px] pr-4 text-right">Actions</TableHead>
            </TableRow></TableHeader>
            <TableBody>{data.orders.map((order) => <TableRow key={order.id}>
              <TableCell className="min-w-[155px] max-w-[240px] pl-4"><button className="text-left font-semibold hover:underline" onClick={() => setDetail(order.id)}>{order.name}</button><p className="mt-1 truncate text-xs text-muted-foreground">{order.product_name}</p></TableCell>
              <TableCell><PaymentBadge order={order} /></TableCell>
              <TableCell><OrderStatusSelect order={order} busy={busy} update={(value) => void mutate(order.id, value)} /></TableCell>
              <TableCell className="whitespace-nowrap text-xs text-muted-foreground"><time dateTime={order.created_at}>
                {shortDate(order.created_at)}<span className="mt-1 block">{new Date(order.created_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</span>
              </time></TableCell>
              <TableCell className="whitespace-nowrap text-right font-medium tabular-nums">{currency.format(orderTotal(order))}</TableCell>
              <TableCell><div className="flex items-center justify-end gap-1"><Button variant="ghost" size="icon" className="size-8" onClick={() => setDetail(order.id)} aria-label={`View order for ${order.name}`}><Eye /></Button><Button variant="ghost" size="icon" className="size-8 text-red-600" disabled={busy} onClick={() => setRemove(order)} aria-label={`Remove order for ${order.name}`}><Trash2 /></Button></div></TableCell>
            </TableRow>)}</TableBody>
          </Table>
        </div>
      </>}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t p-4 text-sm text-muted-foreground">
        <span>{data?.total ?? 0} orders</span><div className="flex items-center gap-2"><Button variant="outline" size="icon" className="size-11 xl:size-10" aria-label="Previous page" disabled={page === 1 || loading} onClick={() => setPage((p) => p - 1)}><ChevronLeft /></Button><span>Page {page} of {pages}</span><Button variant="outline" size="icon" className="size-11 xl:size-10" aria-label="Next page" disabled={page >= pages || loading} onClick={() => setPage((p) => p + 1)}><ChevronRight /></Button></div>
      </div>
    </Card>
    {selected && <OrderDetails order={selected} close={() => setDetail(null)} busy={busy} update={(value) => void mutate(selected.id, value)} />}
    <AlertDialog open={Boolean(remove)} onOpenChange={(open) => { if (!open && !busy) setRemove(null) }}>
      <AlertDialogContent className="aura-admin-dialog w-[calc(100%-24px)] rounded-xl max-sm:p-4">
        <AlertDialogHeader><AlertDialogTitle>Remove this order?</AlertDialogTitle><AlertDialogDescription>This removes the purchase request for {remove?.name} from the order list.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter className="gap-2 [&>*]:min-h-11"><AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={(event) => { event.preventDefault(); if (remove) void mutate(remove.id, "remove") }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">{busy ? "Removing…" : "Remove order"}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
}
