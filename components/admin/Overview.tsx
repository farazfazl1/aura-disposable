"use client"

import Link from "next/link"
import { ArrowDownRight, ArrowRight, Boxes, CircleDot, Clock3, FileText, Plus, ShoppingBag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useAdminQuery, useVisibleRefresh } from "@/components/admin/admin-api"
import {
  AssetThumbnail, CategoryBadge, currency, DeliveryBadge, EmptyState, ErrorState, LoadingState,
  PageHeading, PaymentBadge, ProductStatusBadge, shortDate,
} from "@/components/admin/admin-ui"
import { activeVariantCount, type ProductRecord } from "@/lib/catalog-model"
import { type PurchaseRequest, orderTotal } from "@/lib/admin-orders"

type OverviewData = {
  pending: number; active: number; variants: number; drafts: number; outOfStock: number
  inactive: number
  recent: PurchaseRequest[]; recentProducts: ProductRecord[]
}

export default function Overview() {
  const { data, error, reload } = useAdminQuery<OverviewData>("/overview")
  useVisibleRefresh(reload)
  const metrics = data ? [
    { label: "Pending orders", value: data.pending, icon: Clock3, link: "/admin-aura/orders?status=pending", action: "Review orders", emphasis: true },
    { label: "Active products", value: data.active, icon: Boxes, link: "/admin-aura/products?status=active", action: "View catalog", emphasis: false },
    { label: "Available variants", value: data.variants, icon: CircleDot, link: "/admin-aura/products", action: "View sizes & colors", emphasis: false },
  ] : []
  return <div className="space-y-4 sm:space-y-6">
    <PageHeading title="Store overview" description="Manage your products and keep orders moving."
      actions={<>
        <Button asChild variant="outline" size="lg"><Link href="/admin-aura/orders" prefetch={false}><ShoppingBag />Manage orders</Link></Button>
        <Button asChild size="lg"><Link href="/admin-aura/products/new" prefetch={false}><Plus />Add product</Link></Button>
      </>} />
    {error && <ErrorState error={error} retry={reload} />}
    {!data && <LoadingState />}
    {data && <>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
        {metrics.map((metric) => <Link key={metric.label} href={metric.link} prefetch={false} className={`${metric.emphasis ? "col-span-2 sm:col-span-1 " : ""}min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}>
          <Card className={`group flex min-h-[116px] flex-col justify-between rounded-xl p-3.5 shadow-none transition-colors hover:border-[#94ab9e] sm:min-h-[138px] sm:p-5 ${metric.emphasis ? "border-[#cfd8bf] bg-[#edf3e6]" : "bg-white"}`}>
            <div className="flex items-start justify-between gap-1.5 text-xs font-medium leading-4 text-muted-foreground sm:text-sm">
              {metric.label}<metric.icon className="size-[18px] shrink-0 text-[#42644f]" />
            </div>
            <span className="mt-2 text-[32px] font-semibold leading-none tabular-nums tracking-[-0.06em] text-[#17362d] sm:mt-4 sm:text-4xl">{metric.value}</span>
            <span className="mt-2.5 flex items-center justify-between gap-1 text-[11px] font-medium text-[#42644f] sm:mt-4 sm:text-xs">
              {metric.action}<ArrowRight className="size-3.5 shrink-0 transition-transform group-hover:translate-x-1" />
            </span>
          </Card>
        </Link>)}
      </div>
      {(data.drafts > 0 || data.inactive > 0 || data.outOfStock > 0) && <div className="flex flex-wrap gap-2 [&>*]:min-h-11 sm:gap-3">
        {data.drafts > 0 && <Button asChild variant="outline"><Link href="/admin-aura/products?status=draft" prefetch={false}><FileText />{data.drafts} draft{data.drafts === 1 ? "" : "s"}</Link></Button>}
        {data.inactive > 0 && <Button asChild variant="outline"><Link href="/admin-aura/products?status=inactive" prefetch={false}><ArrowDownRight />{data.inactive} inactive</Link></Button>}
        {data.outOfStock > 0 && <Button asChild variant="outline"><Link href="/admin-aura/products?status=active" prefetch={false}><ArrowDownRight />{data.outOfStock} out of stock</Link></Button>}
      </div>}
      <Card className="rounded-xl shadow-none">
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 border-b px-3.5 py-3.5 sm:px-5 sm:py-5">
          <div className="min-w-0"><h2 className="text-[17px] font-semibold tracking-tight">Recent orders</h2><p className="mt-1 text-xs text-muted-foreground">Latest purchase requests and delivery status.</p></div>
          <Button variant="outline" size="sm" className="h-11 shrink-0 sm:h-9" asChild><Link href="/admin-aura/orders" prefetch={false}>All orders<ArrowRight /></Link></Button>
        </CardHeader>
        {data.recent.length === 0 ? <div className="p-5"><EmptyState title="No orders yet" description="New purchase requests will appear here." /></div> : <>
          <div className="divide-y xl:hidden">
            {data.recent.map((order) => <Link key={order.id} href="/admin-aura/orders" prefetch={false} className="block space-y-2 px-3.5 py-3 transition-colors hover:bg-[#f3f6f0] sm:px-5">
              <div className="flex items-start justify-between gap-2">
                <div data-private-order className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{order.name}</p><p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{order.product_name}</p></div>
                <span className="shrink-0 text-sm font-semibold tabular-nums">{currency.format(orderTotal(order))}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2"><DeliveryBadge order={order} /><PaymentBadge order={order} /><time dateTime={order.created_at} className="text-[11px] text-muted-foreground">{shortDate(order.created_at)}</time></div>
            </Link>)}
          </div>
          <div className="hidden xl:block">
            <Table>
              <TableHeader><TableRow className="bg-[#f3f5f0] hover:bg-[#f3f5f0]">
                <TableHead className="pl-5">Order</TableHead><TableHead>Payment</TableHead><TableHead>Delivery</TableHead><TableHead className="hidden sm:table-cell">Date</TableHead><TableHead className="pr-5 text-right">Total</TableHead>
              </TableRow></TableHeader>
              <TableBody>{data.recent.map((order) => {
                return <TableRow key={order.id}>
                  <TableCell className="max-w-[200px] pl-5"><Link href="/admin-aura/orders" prefetch={false} className="font-semibold hover:underline">{order.name}</Link>
                    <p className="mt-1 truncate text-xs text-muted-foreground">{order.product_name}</p></TableCell>
                  <TableCell><PaymentBadge order={order} /></TableCell><TableCell><DeliveryBadge order={order} /></TableCell>
                  <TableCell className="hidden whitespace-nowrap text-xs text-muted-foreground sm:table-cell">{shortDate(order.created_at)}</TableCell>
                  <TableCell className="whitespace-nowrap pr-5 text-right font-semibold tabular-nums">{currency.format(orderTotal(order))}</TableCell>
                </TableRow>
              })}</TableBody>
            </Table>
          </div>
        </>}
      </Card>
      <Card className="rounded-xl shadow-none">
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 px-3.5 py-3.5 sm:px-5 sm:py-5">
          <div className="min-w-0"><h2 className="text-[17px] font-semibold tracking-tight">Catalog at a glance</h2><p className="mt-1 text-xs text-muted-foreground">Recently updated products.</p></div>
          <Button asChild variant="outline" size="sm" className="h-11 shrink-0 sm:h-9"><Link href="/admin-aura/products" prefetch={false}>All products<ArrowRight /></Link></Button>
        </CardHeader>
        <CardContent className="grid gap-3 px-3.5 pb-3.5 pt-0 sm:grid-cols-2 sm:px-5 sm:pb-5 xl:grid-cols-4">
          {data.recentProducts.map((product) => <Link key={product.id} href={`/admin-aura/products/${product.id}`} prefetch={false} className="group rounded-xl border bg-white p-3 hover:border-[#94ab9e]">
            <div className="flex items-center gap-3"><AssetThumbnail className="size-[54px]" src={product.listingImage} alt={product.name} />
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold group-hover:underline">{product.name}</p><p className="mt-1 text-xs text-muted-foreground">{product.status === "active" ? `${activeVariantCount(product)} available` : product.status === "inactive" ? "Out of stock" : "Draft"}</p></div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-1"><CategoryBadge type={product.type} /><ProductStatusBadge status={product.status} /></div>
          </Link>)}
        </CardContent>
      </Card>
    </>}
  </div>
}
