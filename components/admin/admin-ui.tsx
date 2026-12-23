"use client"

import type { ReactNode } from "react"
import { AlertCircle, Image as ImageIcon, Loader2, PackageOpen } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { adminThumbnail } from "@/lib/admin-thumbnails"
import type { ProductCategory, ProductStatus } from "@/lib/catalog-model"
import { type DeliveryStatus, type PurchaseRequest, isPaymentTestOrder } from "@/lib/admin-orders"

export const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })
export const shortDate = (date: string) => new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })

export const categoryName = (value: string) => value.charAt(0).toUpperCase() + value.slice(1)

export const productStatusLabels: Record<ProductStatus, string> = {
  active: "Active",
  inactive: "Inactive",
  draft: "Draft",
  archived: "Hidden",
}

const categoryColors: Record<ProductCategory, string> = {
  indica: "bg-[#f0e9fa] text-[#654198]",
  sativa: "bg-[#fbf0d7] text-[#896116]",
  hybrid: "bg-[#e2f1e7] text-[#276344]",
}
const statusColors: Record<ProductStatus, string> = {
  active: "bg-[#e5f3e8] text-[#216745]",
  inactive: "bg-[#eef0ee] text-[#52645a]",
  draft: "bg-[#f5ecda] text-[#865b1a]",
  archived: "bg-[#f1ecec] text-[#735b5b]",
}

export function CategoryBadge({ type }: { type: ProductCategory }) {
  return <Badge className={cn("border-none font-medium", categoryColors[type])}>{categoryName(type)}</Badge>
}

export function ProductStatusBadge({ status }: { status: ProductStatus }) {
  return <Badge className={cn("gap-1.5 border-none font-medium", statusColors[status])}>
    <span className="size-1.5 shrink-0 rounded-full bg-current" />{productStatusLabels[status]}
  </Badge>
}

export const deliveryLabels: Record<DeliveryStatus, string> = {
  pending: "Pending", out_for_delivery: "Out for delivery", delivered: "Delivered",
}

export const deliveryStatusColors: Record<DeliveryStatus, string> = {
  pending: "bg-[#fbf0d7] text-[#896116]",
  out_for_delivery: "bg-[#eee9f8] text-[#654198]",
  delivered: "bg-[#e5f3e8] text-[#216745]",
}

export function DeliveryBadge({ order }: { order: PurchaseRequest }) {
  if (isPaymentTestOrder(order)) return <Badge variant="outline">Payment test</Badge>
  const status = order.status ?? "pending"
  return <Badge className={cn("border-none font-medium", deliveryStatusColors[status])}>{deliveryLabels[status]}</Badge>
}

export function PaymentBadge({ order }: { order: PurchaseRequest }) {
  return <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium">
    <span className={cn("size-2 rounded-full", order.paykings_transaction_id ? "bg-[#218455]" : "bg-[#9aa8a0]")} />
    {order.paykings_transaction_id ? "Paid via PayKings" : "Pay on delivery"}
  </span>
}

export function PageHeading({ title, description, actions, actionsClassName }: { title: string; description?: string; actions?: ReactNode; actionsClassName?: string }) {
  return <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
    <div className="min-w-0">
      <h1 className="break-words text-[26px] font-semibold leading-tight tracking-[-0.04em] sm:text-[32px]">{title}</h1>
      {description && <p className="mt-1.5 text-sm leading-5 text-muted-foreground sm:leading-6">{description}</p>}
    </div>
    {actions && <div className={cn("flex w-full shrink-0 flex-wrap items-center gap-2 [&>*]:min-h-11 [&>*]:flex-1 [&>*]:px-3 sm:w-auto sm:[&>*]:flex-none sm:[&>*]:px-4", actionsClassName)}>{actions}</div>}
  </div>
}

export function ErrorState({ error, retry }: { error: string; retry?: () => void }) {
  return <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
    <AlertCircle className="mt-0.5 size-4 shrink-0" />
    <div className="flex-1">{error}</div>
    {retry && <Button size="sm" variant="outline" onClick={retry} className="h-7">Retry</Button>}
  </div>
}

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return <div role="status" className="flex min-h-32 items-center justify-center gap-2 text-sm text-muted-foreground">
    <Loader2 className="size-4 animate-spin" />{label}
  </div>
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <Card className="flex flex-col items-center gap-2 px-6 py-12 text-center shadow-none">
    <span className="grid size-12 place-items-center rounded-xl bg-muted"><PackageOpen className="size-6 text-muted-foreground" /></span>
    <h3 className="mt-2 text-base font-semibold">{title}</h3>
    <p className="max-w-xs text-sm text-muted-foreground">{description}</p>
    {action && <div className="mt-3">{action}</div>}
  </Card>
}

export function AssetThumbnail({ src, alt, className }: { src?: string; alt: string; className?: string }) {
  return <div className={cn("relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted", className)}>
    {src ? <img src={adminThumbnail(src)} alt={alt} loading="lazy" decoding="async" fetchPriority="low" className="h-full w-full object-cover" />
      : <ImageIcon className="size-5 text-muted-foreground" aria-label="No image" />}
  </div>
}
