"use client"

import { useState } from "react"
import { Search, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { useAdminQuery } from "@/components/admin/admin-api"
import { EmptyState, ErrorState, LoadingState, PageHeading } from "@/components/admin/admin-ui"
import { ImagePreview, MediaPicker } from "@/components/admin/MediaPicker"
import type { MediaAsset, MediaKind } from "@/lib/catalog-model"

export default function MediaPage() {
  const { data, error, loading, reload } = useAdminQuery<MediaAsset[]>("/media")
  const [kind, setKind] = useState<MediaKind>("listing")
  const [query, setQuery] = useState("")
  const [open, setOpen] = useState(false)
  const [preview, setPreview] = useState<MediaAsset | null>(null)
  const assets = (data ?? []).filter((asset) => asset.kind === kind && asset.name.toLowerCase().includes(query.trim().toLowerCase()))
  return <div className="space-y-4 sm:space-y-6">
    <PageHeading title="Media library" description="Manage reusable listing covers and transparent product images."
      actions={<Button size="lg" onClick={() => setOpen(true)}><Upload />Upload image</Button>} />
    {error && <ErrorState error={error} retry={reload} />}
    <div className="flex flex-col items-start justify-between gap-3 sm:flex-row">
      <Tabs className="w-full sm:w-auto" value={kind} onValueChange={(value) => setKind(value as MediaKind)}>
        <TabsList className="grid h-auto w-full grid-cols-2"><TabsTrigger className="min-h-11 lg:min-h-8" value="listing">Listing covers</TabsTrigger><TabsTrigger className="min-h-11 lg:min-h-8" value="hero">Hero images</TabsTrigger></TabsList>
      </Tabs>
      <label className="relative w-full sm:max-w-[270px]"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input aria-label="Search images" type="search" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" placeholder="Search images" />
      </label>
    </div>
    <p className="text-sm text-muted-foreground">{kind === "hero" ? "Product hero files require a transparent background in PNG or WebP format." : "These images are used on the product cards in the storefront."}</p>
    {!data && loading ? <LoadingState /> : assets.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {assets.map((asset) => <Card key={asset.key} className="overflow-hidden rounded-xl border shadow-none">
        <button type="button" className="block w-full text-left" onClick={() => setPreview(asset)}>
          <div className="p-2"><ImagePreview source={asset.path} name={asset.name} kind={asset.kind} className="aspect-square" /></div>
          <div className="space-y-1 px-3 pb-3"><p className="truncate text-sm font-medium" title={asset.name}>{asset.name}</p><p className="text-[11px] text-muted-foreground">{asset.width} × {asset.height} · {asset.mime.split("/")[1].toUpperCase()}</p></div>
        </button>
      </Card>)}
    </div> : <EmptyState title="No images found" description="Upload a new image or clear the search." />}
    {open && <MediaPicker open={open} onOpenChange={(value) => { setOpen(value); if (!value) reload() }} kind={kind} onSelect={() => reload()} />}
    <Dialog open={Boolean(preview)} onOpenChange={(value) => { if (!value) setPreview(null) }}>
      <DialogContent className="aura-admin-dialog w-[calc(100%-24px)] max-w-xl rounded-xl max-sm:p-4">
        <DialogHeader className="pr-9 text-left sm:pr-5"><DialogTitle className="break-all">{preview?.name}</DialogTitle><DialogDescription>{preview?.width} × {preview?.height} · {preview?.mime}</DialogDescription></DialogHeader>
        {preview && <ImagePreview source={preview.path} name={preview.name} kind={preview.kind} fullSize className="max-h-[56svh] min-h-48 aspect-square" />}
      </DialogContent>
    </Dialog>
  </div>
}
