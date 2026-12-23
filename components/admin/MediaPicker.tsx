"use client"

import { useEffect, useRef, useState } from "react"
import { CheckCircle2, ImagePlus, Loader2, UploadCloud } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { adminRequest, useAdminQuery } from "@/components/admin/admin-api"
import { EmptyState, ErrorState, LoadingState } from "@/components/admin/admin-ui"
import { MAX_IMAGE_BYTES, MAX_IMAGE_MB, type MediaAsset, type MediaKind } from "@/lib/catalog-model"
import { cn } from "@/lib/utils"
import { adminThumbnail } from "@/lib/admin-thumbnails"

export const HERO_IMAGE_GUIDE = "Upload a PNG or WebP with a transparent background. Keep the entire product in frame, from top to bottom."
export const LISTING_IMAGE_GUIDE = "Choose a square product cover for the storefront listing. JPEG, PNG or WebP."

export function ImagePreview({ source, name, kind, gradient, className, fullSize = false }: {
  source?: string; name: string; kind: MediaKind; gradient?: string; className?: string; fullSize?: boolean
}) {
  return <div className={cn("flex items-center justify-center overflow-hidden rounded-lg border",
    kind === "hero" ? "aura-admin-checkerboard" : "bg-[#f0f3ed]", className)}
    style={gradient ? { background: gradient } : undefined}>
    {source ? <img src={fullSize ? source : adminThumbnail(source)} alt={name} loading={fullSize ? "eager" : "lazy"} decoding="async" fetchPriority={fullSize ? "auto" : "low"} className={cn("h-full w-full", kind === "hero" ? "object-contain p-2" : "object-cover")} />
      : <ImagePlus className="size-7 text-[#8b9b90]" aria-hidden="true" />}
  </div>
}

export function MediaPicker({ open, onOpenChange, kind, onSelect, gradient, defaultTab = "upload" }: {
  open: boolean; onOpenChange: (open: boolean) => void; kind: MediaKind; onSelect: (asset: MediaAsset) => void;
  gradient?: string; defaultTab?: "upload" | "library"
}) {
  const { data: assets, loading, error: loadError, reload } = useAdminQuery<MediaAsset[]>(open ? "/media" : null)
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [selected, setSelected] = useState<MediaAsset | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState(defaultTab)
  const [search, setSearch] = useState("")
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!file) { setPreviewUrl(null); return }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  function chooseFile(next?: File) {
    setError(""); setSelected(null)
    if (!next) return
    if (next.size > MAX_IMAGE_BYTES) { setError(`Choose an image up to ${MAX_IMAGE_MB} MB.`); setFile(null); return }
    setFile(next)
  }
  async function upload() {
    if (!file) return
    setBusy(true); setError("")
    try {
      const body = new FormData()
      body.append("kind", kind); body.append("file", file)
      const asset = await adminRequest<MediaAsset>("/media", { method: "POST", body })
      setSelected(asset); setFile(null); reload()
    } catch (failure) { setError((failure as Error).message) }
    finally { setBusy(false) }
  }
  const visible = (assets ?? []).filter((asset) =>
    asset.kind === kind && asset.name.toLowerCase().includes(search.toLowerCase()))
  function close(nextOpen: boolean) {
    if (!nextOpen && busy) return
    if (!nextOpen) {
      setFile(null); setSelected(null); setError(""); setSearch(""); setTab(defaultTab)
    }
    onOpenChange(nextOpen)
  }
  return <Dialog open={open} onOpenChange={close}>
    <DialogContent className="aura-admin-dialog max-h-[90svh] w-[calc(100%-24px)] max-w-[760px] overflow-y-auto rounded-xl max-sm:gap-3 max-sm:p-4">
      <DialogHeader className="pr-9 text-left sm:pr-5">
        <DialogTitle>{kind === "hero" ? "Product hero image" : "Listing cover"}</DialogTitle>
        <DialogDescription>{kind === "hero" ? HERO_IMAGE_GUIDE : LISTING_IMAGE_GUIDE}</DialogDescription>
      </DialogHeader>
      <Tabs value={tab} onValueChange={(value) => { setTab(value as "upload" | "library"); setError("") }}>
        <TabsList className="grid h-auto w-full grid-cols-2"><TabsTrigger className="min-h-11 sm:min-h-8" value="upload">Upload image</TabsTrigger><TabsTrigger className="min-h-11 sm:min-h-8" value="library">Media library</TabsTrigger></TabsList>
        <TabsContent value="upload" className="mt-4 space-y-3">
          <input ref={inputRef} type="file" aria-label={kind === "hero" ? "Select transparent hero image" : "Select listing cover"} accept={kind === "hero" ? "image/png,image/webp" : "image/jpeg,image/png,image/webp"} className="sr-only" onChange={(event) => {
            chooseFile(event.target.files?.[0]); event.target.value = ""
          }} tabIndex={-1} />
          {!previewUrl && !selected && <button type="button" className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#b8c5bb] bg-[#f7f8f4] p-8 text-center transition-colors hover:bg-[#edf3e6]" onClick={() => inputRef.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); chooseFile(event.dataTransfer.files[0]) }}>
            <UploadCloud className="size-9 text-[#42644f]" /><span className="font-semibold">Choose an image</span><span className="text-xs text-muted-foreground">{kind === "hero" ? "Transparent PNG or WebP" : "JPEG, PNG or WebP"} · Up to {MAX_IMAGE_MB} MB</span>
          </button>}
          {(previewUrl || selected) && <>
            <div className={cn("grid gap-3", kind === "hero" && gradient && "sm:grid-cols-2")}>
              <div><p className="mb-1.5 text-xs font-medium text-muted-foreground">{kind === "hero" ? "Transparency preview" : "Listing preview"}</p><ImagePreview kind={kind} source={selected?.path ?? previewUrl ?? undefined} name={file?.name ?? selected?.name ?? "Selected image"} className="h-52" /></div>
              {kind === "hero" && gradient && <div><p className="mb-1.5 text-xs font-medium text-muted-foreground">Product background</p><ImagePreview kind="hero" gradient={gradient} source={selected?.path ?? previewUrl ?? undefined} name="Preview against product theme" className="h-52" /></div>}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="min-w-0 max-w-[70%] truncate font-medium">{file?.name ?? selected?.name}</span><Button variant="outline" type="button" size="sm" className="h-11 sm:h-9" onClick={() => inputRef.current?.click()} disabled={busy}>Choose another</Button></div>
          </>}
          {error && <ErrorState error={error} />}
          {selected && !file && <div className="flex items-center gap-2 rounded-lg bg-[#e5f3e8] p-3 text-xs text-[#216745]"><CheckCircle2 className="size-4 shrink-0" />Image validated. Select it to use in your product.</div>}
          {file && <Button className="h-11 w-full sm:h-10 sm:w-auto" onClick={upload} disabled={busy}>{busy ? <><Loader2 className="animate-spin" />Checking image…</> : <><UploadCloud />Upload image</>}</Button>}
        </TabsContent>
        <TabsContent value="library" className="mt-4 space-y-3">
          <Input aria-label="Search media" type="search" placeholder="Search images" value={search} onChange={(e) => setSearch(e.target.value)} />
          {loadError && <ErrorState error={loadError} retry={reload} />}
          {loading && !assets ? <LoadingState /> : visible.length === 0 ? <EmptyState title="No images found" description="Upload an image to add it to your library." /> : <div className="grid max-h-[360px] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3">
            {visible.map((asset) => <button key={asset.key} type="button" className={cn("rounded-lg border p-2 text-left transition-shadow hover:border-[#698d78]", selected?.key === asset.key && "border-[#42644f] ring-2 ring-[#42644f]/30")}
              onClick={() => { setSelected(asset); setFile(null); setError("") }} aria-pressed={selected?.key === asset.key}>
              <ImagePreview kind={kind} source={asset.path} name={asset.name} className="aspect-square" />
              <p className="mt-2 truncate text-xs font-medium" title={asset.name}>{asset.name}</p>
              <p className="text-[11px] text-muted-foreground">{asset.width} × {asset.height}</p>
            </button>)}
          </div>}
        </TabsContent>
      </Tabs>
      <DialogFooter className="sticky bottom-0 z-10 grid grid-cols-2 gap-2 border-t bg-background pt-3 [&>*]:h-11 sm:static sm:flex sm:[&>*]:h-10">
        <Button type="button" variant="outline" onClick={() => close(false)} disabled={busy}>Cancel</Button>
        <Button type="button" disabled={!selected || busy} onClick={() => { if (selected) { onSelect(selected); close(false) } }}>Use image</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}

export function MediaField({ kind, value, onChange, label, gradient }: {
  kind: MediaKind; value: string; onChange: (path: string) => void; label: string; gradient?: string
}) {
  const [open, setOpen] = useState(false)
  return <div className="space-y-2.5">
    <div className="flex flex-wrap items-center justify-between gap-2"><p className="min-w-0 break-words text-sm font-semibold [overflow-wrap:anywhere]">{label}</p>
      <Button type="button" variant="outline" size="sm" className="h-11 shrink-0 lg:h-9" onClick={() => setOpen(true)}>{value ? "Change image" : "Choose image"}</Button>
    </div>
    <p className="text-xs leading-relaxed text-muted-foreground">{kind === "hero" ? HERO_IMAGE_GUIDE : LISTING_IMAGE_GUIDE}</p>
    <button type="button" onClick={() => setOpen(true)} className="block w-full text-left" aria-label={`Choose ${label.toLowerCase()}`}>
      <ImagePreview source={value} kind={kind} name={label} className={kind === "hero" ? "h-40" : "aspect-square max-h-[270px]"} />
    </button>
    {value && <div className="flex items-center gap-1.5 text-xs text-[#216745]"><CheckCircle2 className="size-3.5" />{kind === "hero" ? "Transparent image selected" : "Cover selected"}</div>}
    {open && <MediaPicker open={open} onOpenChange={setOpen} kind={kind} gradient={gradient} onSelect={(asset) => onChange(asset.path)} />}
  </div>
}
