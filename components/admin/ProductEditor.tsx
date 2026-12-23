"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ArrowUpRight, Eye, EyeOff, Loader2, Plus, Save, Undo2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useToast } from "@/hooks/use-toast"
import { adminRequest, useAdminQuery } from "@/components/admin/admin-api"
import { categoryName, currency, ErrorState, LoadingState, PageHeading, ProductStatusBadge } from "@/components/admin/admin-ui"
import { ImagePreview, MediaField } from "@/components/admin/MediaPicker"
import ProductVariants from "@/components/admin/ProductVariants"
import { activeVariantCount, categories, isStorefrontStatus, newProductData, productData, productDataSchema, type ProductData, type ProductRecord, type ProductStatus } from "@/lib/catalog-model"
import { calculateBasketPricing, effectiveDiscount, PERMANENT_DISCOUNT_PERCENT } from "@/lib/pricing"
import { productTheme } from "@/lib/product-appearance"
import { cn } from "@/lib/utils"

const editorSections = [
  { id: "product-information", label: "Details" },
  { id: "product-variants", label: "Sizes & colors" },
  { id: "product-visibility", label: "Visibility" },
  { id: "product-pricing", label: "Pricing" },
  { id: "product-images", label: "Images" },
]

function TagsField({ name, tags, update, example }: { name: string; tags: string[]; update: (tags: string[]) => void; example: string }) {
  const [text, setText] = useState("")
  function add() {
    const next = text.split(",").map((value) => value.trim()).filter(Boolean)
    const existing = new Set(tags.map((value) => value.toLowerCase()))
    const unique = next.filter((value) => {
      if (existing.has(value.toLowerCase()) || value.length > 80) return false
      existing.add(value.toLowerCase()); return true
    })
    if (unique.length) update([...tags, ...unique].slice(0, 30))
    setText("")
  }
  return <div className="space-y-2">
    <Label htmlFor={`tags-${name}`}>{name}</Label>
    <div className="flex flex-wrap gap-1.5">
      {tags.map((tag) => <span key={tag} className="inline-flex max-w-full items-center gap-0.5 rounded-full bg-[#edf2e9] py-0 pl-3 pr-0.5 text-xs font-medium text-[#385543] lg:gap-1 lg:px-2.5 lg:py-1">
        <span className="break-all">{tag}</span><button type="button" aria-label={`Remove ${tag} from ${name}`} className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-[#d8e6d9] lg:size-5" onClick={() => update(tags.filter((value) => value !== tag))}><X className="size-4 lg:size-3" /></button>
      </span>)}
    </div>
    <div className="flex gap-2"><Input id={`tags-${name}`} aria-label={`Add ${name.toLowerCase()} tag`} placeholder={example} value={text} onChange={(e) => setText(e.target.value)} onBlur={add} onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add() } }} />
      <Button type="button" variant="outline" size="icon" className="size-11 shrink-0 lg:size-10" aria-label={`Add ${name.toLowerCase()} tag`} onClick={add}><Plus /></Button></div>
  </div>
}

function PreviewDialog({ product, slug, open, onOpenChange }: { product: ProductData; slug: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const [colorId, setColorId] = useState(product.colors[0]?.id)
  const [mobile, setMobile] = useState(false)
  const theme = productTheme({ slug, type: product.type })
  const image = product.colors.find((color) => color.id === colorId)?.image ?? product.colors[0]?.image ?? product.heroImage
  const name = product.name || "Product name"
  const [firstWord, ...otherWords] = name.split(/\s+/)
  const discount = effectiveDiscount(product.discountPercent)
  const unavailable = product.status === "inactive" || (product.status === "active" && activeVariantCount(product) === 0)
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="aura-admin-dialog max-h-[90svh] w-[calc(100%-24px)] max-w-[920px] overflow-y-auto rounded-xl max-sm:gap-3 max-sm:p-4">
      <DialogHeader className="pr-9 text-left sm:pr-5"><DialogTitle>Storefront preview</DialogTitle><DialogDescription>Review the listing cover and the full hero image before saving.</DialogDescription></DialogHeader>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">{product.colors.map((color) => <Button key={color.id} type="button" size="sm" className="h-11 sm:h-9" variant={color.id === colorId ? "default" : "outline"} onClick={() => setColorId(color.id)}><span className="size-3 rounded-full border border-black/10" style={{ backgroundColor: color.swatch }} />{color.name}</Button>)}</div>
        <div className="flex gap-1"><Button variant={!mobile ? "default" : "outline"} size="sm" className="h-11 sm:h-9" onClick={() => setMobile(false)}>Desktop</Button><Button variant={mobile ? "default" : "outline"} size="sm" className="h-11 sm:h-9" onClick={() => setMobile(true)}>Mobile</Button></div>
      </div>
      <div className={cn("mx-auto grid w-full gap-4", mobile ? "max-w-[360px]" : "sm:grid-cols-[200px_minmax(0,1fr)]")}>
        <div className="space-y-2"><h3 className="text-xs font-semibold text-muted-foreground">Listing cover</h3><div className="overflow-hidden rounded-lg border"><div className="relative">
          <ImagePreview kind="listing" source={product.listingImage} name={name} fullSize className="aspect-square rounded-none border-none" />
          {unavailable && <div aria-hidden="true" className="aura-unavailable-hatch" />}
          {(unavailable || discount > 0) && <span className={cn("absolute left-2 top-2 rounded-full px-2 py-1 text-[10px] font-bold text-white", unavailable ? "bg-[#26332c]" : "bg-[#6f42c1]")}>{unavailable ? "Out of stock" : `${discount}% off`}</span>}
        </div><div className="space-y-1 p-3"><p className="break-words font-bold uppercase">{name}</p><p className="text-xs text-muted-foreground">{categoryName(product.type)}</p><p className="font-semibold">{currency.format(product.priceCents / 100)}</p></div></div></div>
        <div className="space-y-2"><h3 className="text-xs font-semibold text-muted-foreground">Product hero</h3><div className="relative isolate flex min-h-[310px] flex-col items-center overflow-hidden rounded-xl border" style={{ background: `linear-gradient(180deg, ${theme.heroStart}, ${theme.heroMiddle}, ${theme.heroEnd})` }}>
          <div className="absolute inset-x-3 top-7 text-center font-black uppercase leading-[0.86] tracking-[-0.06em]" style={{ fontSize: mobile ? "40px" : "clamp(35px, 5vw, 65px)", color: theme.heroDeep, fontFamily: '"Archivo Black", Inter, sans-serif', overflowWrap: "anywhere" }}>
            <span className="block text-transparent" style={{ WebkitTextStroke: `1.5px ${theme.heroDeep}` }}>{firstWord}</span>
            <span className="block">{otherWords.join(" ") || firstWord}</span>
          </div>
          <div className="absolute top-12 size-[230px] rounded-full border border-white/30" />
          {image ? <img src={image} alt={name} className="relative z-10 mt-12 h-[260px] w-full object-contain p-2 drop-shadow-xl" />
            : <p className="relative z-10 mt-40 rounded bg-white/80 px-3 py-2 text-xs">No hero image selected</p>}
        </div></div>
      </div>
    </DialogContent>
  </Dialog>
}

function Editor({ initial }: { initial?: ProductRecord }) {
  const router = useRouter()
  const { toast } = useToast()
  const [record, setRecord] = useState(initial)
  const [product, setProduct] = useState<ProductData>(initial ? productData(initial) : newProductData())
  const [priceInput, setPriceInput] = useState((product.priceCents / 100).toFixed(2))
  const [discountInput, setDiscountInput] = useState(product.discountPercent === null ? "" : String(product.discountPercent))
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const [preview, setPreview] = useState(false)
  const [dirty, setDirty] = useState(false)
  const errorRef = useRef<HTMLDivElement>(null)
  const change = (patch: Partial<ProductData>) => { setProduct((current) => ({ ...current, ...patch })); setDirty(true) }
  const theme = productTheme({ slug: record?.slug ?? "", type: product.type })
  const gradient = `linear-gradient(180deg, ${theme.heroStart}, ${theme.heroMiddle}, ${theme.heroEnd})`
  const currentDiscount = discountInput.trim() === "" ? null : Number(discountInput)

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "nearest" })
  }, [error])

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = "" }
    const warnBeforeNavigation = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      if (!(event.target instanceof Element)) return
      const link = event.target.closest<HTMLAnchorElement>("a[href]")
      if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return
      const destination = new URL(link.href, window.location.href)
      if (destination.origin !== window.location.origin) return
      if (destination.pathname === window.location.pathname && destination.search === window.location.search) return
      if (!window.confirm("Discard your unsaved changes?")) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener("beforeunload", warn)
    document.addEventListener("click", warnBeforeNavigation, true)
    return () => {
      window.removeEventListener("beforeunload", warn)
      document.removeEventListener("click", warnBeforeNavigation, true)
    }
  }, [dirty])

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (saving) return
    setError("")
    const price = Number(priceInput)
    if (!priceInput.trim() || !Number.isFinite(price) || price <= 0 ||
        Math.abs(price * 100 - Math.round(price * 100)) > 0.000001) {
      setError("Enter a positive price in USD with up to two decimal places."); return
    }
    const parsed = productDataSchema.safeParse({ ...product, priceCents: Math.round(price * 100), discountPercent: currentDiscount })
    if (!parsed.success) { setError(parsed.error.issues[0].message); return }
    setSaving(true)
    try {
      const updated = await adminRequest<ProductRecord>(record ? `/products/${record.id}` : "/products", {
        method: record ? "PUT" : "POST", body: JSON.stringify(record ? { revision: record.revision, data: parsed.data } : parsed.data),
      })
      setRecord(updated); setProduct(productData(updated))
      setPriceInput((updated.priceCents / 100).toFixed(2)); setDiscountInput(updated.discountPercent === null ? "" : String(updated.discountPercent))
      setDirty(false)
      toast({ title: updated.status === "active" ? "Product published" : updated.status === "inactive" ? "Product marked out of stock" : updated.status === "archived" ? "Product hidden" : "Product saved", description: updated.name })
      if (!record) router.replace(`/admin-aura/products/${updated.id}`)
    } catch (failure) { setError((failure as Error).message) }
    finally { setSaving(false) }
  }

  const previewProduct = { ...product, priceCents: Number.isFinite(Number(priceInput)) ? Math.max(0, Math.round(Number(priceInput) * 100)) : product.priceCents, discountPercent: currentDiscount }
  const previewPrice = calculateBasketPricing([{
    slug: record?.slug ?? "", quantity: 1, priceCents: previewProduct.priceCents, discountPercent: currentDiscount,
  }]).pricing.total
  const actions = <>
    <Button type="button" variant="outline" className="h-11" onClick={() => setPreview(true)}><Eye />Preview</Button>
    {record && isStorefrontStatus(record.status) && <Button variant="outline" size="icon" className="size-11 shrink-0" asChild><Link aria-label="View product on storefront" href={`/store/${record.slug}`} target="_blank" prefetch={false}><ArrowUpRight /></Link></Button>}
    <Button type="submit" form="aura-product-form" className="h-11" disabled={saving}>{saving ? <Loader2 className="animate-spin" /> : <Save />}{saving ? "Saving…" : "Save product"}</Button>
  </>
  return <div className="space-y-4 pb-16 lg:space-y-6 lg:pb-0">
    <Link href="/admin-aura/products" prefetch={false} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-[#17362d] lg:min-h-0"><ArrowLeft className="size-4" />Back to products</Link>
    <div className="lg:sticky lg:top-16 lg:z-10 lg:bg-[#f7f8f4]/95 lg:py-2 lg:backdrop-blur">
      <PageHeading title={record ? record.name : "New product"} description={record ? `/store/${record.slug}` : "Add a product to your catalog."} actions={actions} actionsClassName="hidden lg:flex" />
    </div>
    <nav aria-label="Product editor sections" className="grid grid-cols-6 gap-1.5 sm:flex sm:flex-wrap xl:hidden">
      {editorSections.map((section, index) => <a key={section.id} href={`#${section.id}`} className={cn("inline-flex min-h-11 items-center justify-center rounded-lg border bg-white px-2 text-center text-xs font-medium text-[#42644f] hover:bg-[#edf3e6] focus-visible:ring-2 focus-visible:ring-ring sm:px-3", index < 3 ? "col-span-2" : "col-span-3")}>{section.label}</a>)}
    </nav>
    {error && <div ref={errorRef} className="scroll-mt-4 lg:scroll-mt-28"><ErrorState error={error} /></div>}
    <form id="aura-product-form" onSubmit={save} className="grid items-start gap-4 xl:gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,1fr)]">
      <div className="min-w-0 space-y-4 xl:space-y-5">
        <Card id="product-information" className="scroll-mt-4 rounded-xl shadow-none lg:scroll-mt-28">
          <CardHeader className="border-b px-3.5 py-4 sm:px-5 sm:py-5"><h2 className="text-[17px] font-semibold tracking-tight">Product information</h2><p className="text-xs text-muted-foreground">Details displayed on the product page.</p></CardHeader>
          <CardContent className="space-y-5 px-3.5 py-4 sm:px-5 sm:py-5">
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_160px]">
              <div className="space-y-2"><Label htmlFor="product-name">Product name</Label><Input id="product-name" required maxLength={100} value={product.name} onChange={(e) => change({ name: e.target.value })} placeholder="e.g. Laughing Buddha" /></div>
              <div className="space-y-2"><Label htmlFor="category-select">Category</Label><Select value={product.type} onValueChange={(type) => change({ type: type as ProductData["type"] })}><SelectTrigger id="category-select"><SelectValue /></SelectTrigger><SelectContent className="aura-admin-select">{categories.map((type) => <SelectItem key={type} value={type}>{categoryName(type)}</SelectItem>)}</SelectContent></Select></div>
            </div>
            <div className="space-y-2"><Label htmlFor="product-description">Description</Label><Textarea id="product-description" rows={6} maxLength={6000} value={product.description} onChange={(e) => change({ description: e.target.value })} placeholder="Describe this product and its profile." /></div>
            <TagsField name="Taste" tags={product.taste} update={(taste) => change({ taste })} example="e.g. Earthy, Pine" />
            <TagsField name="Effects" tags={product.effects} update={(effects) => change({ effects })} example="e.g. Uplifted, Focused" />
            <TagsField name="Terpenes" tags={product.terpenes} update={(terpenes) => change({ terpenes })} example="e.g. Limonene" />
          </CardContent>
        </Card>
        <ProductVariants product={product} onChange={change} gradient={gradient} />
      </div>
      <div className="min-w-0 space-y-4 xl:space-y-5">
        <Card id="product-visibility" className="scroll-mt-4 rounded-xl shadow-none lg:scroll-mt-28">
          <CardHeader className="border-b px-3.5 py-4 sm:px-5"><div className="flex items-center justify-between"><h2 className="text-[17px] font-semibold tracking-tight">Visibility</h2><ProductStatusBadge status={product.status} /></div></CardHeader>
          <CardContent className="space-y-3 px-3.5 py-4 sm:px-5">
            <Label htmlFor="visibility-select">Product status</Label>
            <Select value={product.status} onValueChange={(value) => change({ status: value as ProductStatus })}>
              <SelectTrigger id="visibility-select"><SelectValue /></SelectTrigger><SelectContent className="aura-admin-select"><SelectItem value="draft">Draft</SelectItem><SelectItem value="active">Active</SelectItem><SelectItem value="inactive">Inactive · Out of stock</SelectItem>{product.status === "archived" && <SelectItem value="archived">Hidden</SelectItem>}</SelectContent>
            </Select>
            <p className="text-xs leading-5 text-muted-foreground">{
              product.status === "active" ? "Visible in the storefront. Enabled variants can be purchased."
                : product.status === "inactive" ? "Visible with a hatched out-of-stock cover. All sizes and colors are unavailable for purchase."
                  : product.status === "archived" ? "Hidden from the storefront. Product details and history are retained."
                    : "A private draft, ready to publish when the product information is complete."
            } Save product to apply your changes.</p>
            {record && (product.status === "archived"
              ? <Button type="button" variant="outline" size="sm" className="h-11 lg:h-9" onClick={() => change({ status: "draft" })}><Undo2 />Restore as draft</Button>
              : <Button type="button" variant="outline" size="sm" className="h-11 text-red-700 hover:text-red-800 lg:h-9" onClick={() => change({ status: "archived" })}><EyeOff />Hide on save</Button>)}
          </CardContent>
        </Card>
        <Card id="product-pricing" className="scroll-mt-4 rounded-xl shadow-none lg:scroll-mt-28">
          <CardHeader className="border-b px-3.5 py-4 sm:px-5"><h2 className="text-[17px] font-semibold tracking-tight">Pricing</h2></CardHeader>
          <CardContent className="space-y-4 px-3.5 py-4 sm:px-5 sm:py-5">
            <div className="space-y-2"><Label htmlFor="product-price">Base price (USD)</Label><div className="relative"><span className="absolute left-3 top-2.5 text-sm text-muted-foreground">$</span><Input className="pl-7 tabular-nums" id="product-price" inputMode="decimal" type="number" min="0.01" step="0.01" required value={priceInput} onChange={(e) => { setPriceInput(e.target.value); setDirty(true) }} /></div></div>
            <div className="space-y-2"><Label htmlFor="product-discount">Product discount (%)</Label><div className="relative"><Input id="product-discount" type="number" step="0.01" min="0" max="100" placeholder={`Default (${PERMANENT_DISCOUNT_PERCENT}%)`} value={discountInput} onChange={(e) => { setDiscountInput(e.target.value); setDirty(true) }} className="pr-8 tabular-nums" /><span className="absolute right-3 top-2.5 text-sm text-muted-foreground">%</span></div>
              <p className="text-xs leading-5 text-muted-foreground">Leave empty to use 30%. Enter 0 for no product discount. Volume pricing still applies.</p></div>
            <div className="flex items-center justify-between gap-2 rounded-lg bg-[#edf3e6] p-3 text-sm text-[#385543]"><span>Single-item price after discount</span><span className="font-semibold tabular-nums">{Number.isFinite(previewPrice) && previewPrice >= 0 ? currency.format(previewPrice) : "—"}</span></div>
          </CardContent>
        </Card>
        <Card id="product-images" className="scroll-mt-4 rounded-xl shadow-none lg:scroll-mt-28">
          <CardHeader className="border-b px-3.5 py-4 sm:px-5"><h2 className="text-[17px] font-semibold tracking-tight">Product images</h2></CardHeader>
          <CardContent className="space-y-5 px-3.5 py-4 sm:px-5 sm:py-5">
            <MediaField kind="listing" label="Listing cover" value={product.listingImage} onChange={(listingImage) => change({ listingImage })} />
            <div className="border-t pt-4">
              {product.colors.length ? <div className="space-y-2"><p className="text-sm font-semibold">Product hero images</p><p className="text-xs leading-5 text-muted-foreground">Upload a transparent PNG or WebP for each color in Sizes & colors.</p><div className="grid grid-cols-2 gap-2">{product.colors.map((color) => <div key={color.id} className="min-w-0"><ImagePreview kind="hero" source={color.image} name={color.name} className="h-24" /><p className="mt-1 truncate text-xs text-muted-foreground">{color.name}</p></div>)}</div></div>
                : <MediaField kind="hero" label="Product hero" value={product.heroImage} gradient={gradient} onChange={(heroImage) => change({ heroImage })} />}
            </div>
          </CardContent>
        </Card>
      </div>
    </form>
    <div role="group" aria-label="Product actions" className="fixed inset-x-0 bottom-[var(--aura-admin-nav-height)] z-30 border-t border-[#dce5dc] bg-[#fffefa] lg:hidden">
      <div className="mx-auto flex max-w-lg items-center gap-2 px-3 py-2 [&>button]:flex-1 [&>button]:px-3">{actions}</div>
    </div>
    {preview && <PreviewDialog product={previewProduct} slug={record?.slug ?? ""} open onOpenChange={setPreview} />}
  </div>
}

export default function ProductEditor({ id }: { id?: string }) {
  const { data, error, reload } = useAdminQuery<ProductRecord>(id ? `/products/${id}` : null)
  if (id && !data) return error ? <ErrorState error={error} retry={reload} /> : <LoadingState label="Loading product…" />
  return <Editor initial={data ?? undefined} />
}
