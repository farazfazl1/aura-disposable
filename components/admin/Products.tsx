"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowUpRight, ChevronLeft, ChevronRight, Edit3, EyeOff, Plus, Search, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { useToast } from "@/hooks/use-toast"
import { adminRequest, useAdminQuery } from "@/components/admin/admin-api"
import { AssetThumbnail, categoryName, CategoryBadge, currency, EmptyState, ErrorState, LoadingState, PageHeading, ProductStatusBadge, productStatusLabels } from "@/components/admin/admin-ui"
import { type ProductRecord, type ProductStatus, activeVariantCount, categories, isStorefrontStatus, productData, productStatuses } from "@/lib/catalog-model"
import { effectiveDiscount, PERMANENT_DISCOUNT_PERCENT } from "@/lib/pricing"

const pageSize = 12

export default function Products({ initialStatus }: { initialStatus?: string }) {
  const { toast } = useToast()
  const router = useRouter()
  const { data: products, setData, loading, error, reload } = useAdminQuery<ProductRecord[]>("/products")
  const [search, setSearch] = useState("")
  const [type, setType] = useState("all")
  const [status, setStatus] = useState(initialStatus && productStatuses.includes(initialStatus as ProductStatus) ? initialStatus : "all")
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState<string | null>(null)
  const [actionError, setActionError] = useState("")
  const [archive, setArchive] = useState<ProductRecord | null>(null)
  const filtered = useMemo(() => (products ?? []).filter((product) => {
    if (type !== "all" && product.type !== type) return false
    if (status === "all" ? product.status === "archived" : product.status !== status) return false
    return [product.name, product.slug, ...product.taste, ...product.effects, ...product.terpenes]
      .join(" ").toLowerCase().includes(search.trim().toLowerCase())
  }), [products, search, type, status])
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pages)
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  async function changeStatus(product: ProductRecord, next: ProductStatus) {
    setBusy(product.id); setActionError("")
    try {
      const updated = await adminRequest<ProductRecord>(`/products/${product.id}`, {
        method: "PUT", body: JSON.stringify({ revision: product.revision, data: { ...productData(product), status: next } }),
      })
      setData((current) => current?.map((row) => row.id === updated.id ? updated : row) ?? [])
      toast({ title: next === "archived" ? "Product hidden" : next === "draft" ? "Product restored as draft" : next === "inactive" ? "Product marked out of stock" : "Product activated" })
      setArchive(null)
    } catch (failure) { setActionError((failure as Error).message); setArchive(null) }
    finally { setBusy(null) }
  }
  return <div className="space-y-6">
    <PageHeading title="Products" description="Inactive products stay visible as out of stock. Use Hide to remove a product from the storefront."
      actions={<Button asChild size="lg"><Link href="/admin-aura/products/new" prefetch={false}><Plus />Add product</Link></Button>} />
    {error && <ErrorState error={error} retry={reload} />}
    {actionError && <ErrorState error={actionError} retry={reload} />}
    <Card className="overflow-hidden rounded-xl shadow-none">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <label className="relative min-w-0 flex-1"><Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
          <Input aria-label="Search products" placeholder="Search products, flavors or effects" className="pl-9" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} />
        </label>
        <Select value={type} onValueChange={(value) => { setType(value); setPage(1) }}>
          <SelectTrigger aria-label="Category filter" className="sm:w-[160px]"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All categories</SelectItem>{categories.map((value) => <SelectItem key={value} value={value}>{categoryName(value)}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={status} onValueChange={(value) => { setStatus(value); setPage(1) }}>
          <SelectTrigger aria-label="Status filter" className="sm:w-[195px]"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All current products</SelectItem>{productStatuses.map((value) => <SelectItem key={value} value={value}>{value === "archived" ? "Hidden products" : productStatusLabels[value]}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {!products && loading ? <LoadingState /> : visible.length === 0 ? <div className="p-4"><EmptyState title="No matching products" description="Change your filters or add a new product." action={<Button asChild size="sm"><Link href="/admin-aura/products/new" prefetch={false}><Plus />Add product</Link></Button>} /></div> : <Table>
        <TableHeader><TableRow className="bg-[#f2f5ef] hover:bg-[#f2f5ef]">
          <TableHead className="min-w-[220px] pl-4">Product</TableHead><TableHead>Category</TableHead><TableHead>Availability</TableHead><TableHead>Price / discount</TableHead><TableHead>Status</TableHead><TableHead className="pr-4 text-right">Actions</TableHead>
        </TableRow></TableHeader>
        <TableBody>{visible.map((product) => {
          const count = product.status === "active" ? activeVariantCount(product) : 0
          const discount = effectiveDiscount(product.discountPercent)
          const editPath = `/admin-aura/products/${product.id}`
          return <TableRow key={product.id}>
            <TableCell className="pl-4">
              <Link href={editPath} prefetch={false} onPointerEnter={() => router.prefetch(editPath)} className="flex items-center gap-3">
                <AssetThumbnail src={product.listingImage} alt={product.name} className="size-[52px]" />
                <div className="min-w-0"><span className="block truncate font-semibold hover:underline">{product.name}</span><span className="mt-1 block max-w-[190px] truncate text-xs text-muted-foreground">/{product.slug}</span></div>
              </Link>
            </TableCell>
            <TableCell><CategoryBadge type={product.type} /></TableCell>
            <TableCell className="whitespace-nowrap">
              <span className="text-sm font-medium">{count > 0 ? product.formats.filter((format) => format.enabled && (!product.colors.length || product.colors.some((color) => color.enabledFormats.includes(format.value)))).map((format) => format.value).join(" · ") : isStorefrontStatus(product.status) ? "Out of stock" : "Hidden from store"}</span>
              <p className="mt-1 text-xs text-muted-foreground">{count} available variant{count === 1 ? "" : "s"}</p>
            </TableCell>
            <TableCell><span className="whitespace-nowrap font-semibold tabular-nums">{currency.format(product.priceCents / 100)}</span>
              <p className="mt-1 whitespace-nowrap text-xs text-muted-foreground">{discount ? `${discount}% off` : "No discount"}{product.discountPercent === null ? " · Default" : ""}</p></TableCell>
            <TableCell><div className="flex items-center gap-2"><ProductStatusBadge status={product.status} />
              {product.status !== "archived" && <Switch aria-label={`Toggle active status for ${product.name}`} checked={product.status === "active"} disabled={busy !== null}
                title="Active products can be purchased. Switching off keeps the listing visible."
                className="data-[state=checked]:bg-[#218455]" onCheckedChange={(active) => void changeStatus(product, active ? "active" : "inactive")} />}</div></TableCell>
            <TableCell className="pr-4"><div className="flex items-center justify-end gap-1 whitespace-nowrap">
              <Button variant="ghost" size="icon" className="size-8" asChild><Link href={editPath} prefetch={false} onPointerEnter={() => router.prefetch(editPath)} aria-label={`Edit ${product.name}`}><Edit3 /></Link></Button>
              {isStorefrontStatus(product.status) && <Button variant="ghost" size="icon" className="size-8" asChild><Link href={`/store/${product.slug}`} target="_blank" prefetch={false} aria-label={`View ${product.name} on storefront`}><ArrowUpRight /></Link></Button>}
              {product.status === "archived"
                ? <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => void changeStatus(product, "draft")} aria-label={`Restore ${product.name} as draft`}><Undo2 />Restore</Button>
                : <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => setArchive(product)} aria-label={`Hide ${product.name} from storefront`} className="text-red-700 hover:text-red-800"><EyeOff />Hide</Button>}
            </div></TableCell>
          </TableRow>
        })}</TableBody>
      </Table>}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t p-4 text-sm text-muted-foreground">
        <span>{filtered.length} products · {PERMANENT_DISCOUNT_PERCENT}% default discount</span>
        <div className="flex items-center gap-2"><Button variant="outline" size="icon" className="size-8" aria-label="Previous products page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft /></Button><span>Page {currentPage} of {pages}</span><Button variant="outline" size="icon" className="size-8" aria-label="Next products page" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}><ChevronRight /></Button></div>
      </div>
    </Card>
    <p className="text-xs text-muted-foreground">The $1 payment verification sample is managed separately from the product catalog.</p>
    <AlertDialog open={Boolean(archive)} onOpenChange={(open) => { if (!open && !busy) setArchive(null) }}>
      <AlertDialogContent className="w-[calc(100%-24px)] rounded-xl">
        <AlertDialogHeader><AlertDialogTitle>Hide {archive?.name} from the storefront?</AlertDialogTitle><AlertDialogDescription>The listing will be removed from the store. Its details, images and history are saved. You can restore it as a draft from Hidden products.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={busy !== null}>Cancel</AlertDialogCancel><AlertDialogAction disabled={busy !== null} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={(event) => { event.preventDefault(); if (archive) void changeStatus(archive, "archived") }}>{busy ? "Hiding…" : "Hide product"}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
}
