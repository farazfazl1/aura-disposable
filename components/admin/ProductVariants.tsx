"use client"

import { useState } from "react"
import { Plus, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { MediaField } from "@/components/admin/MediaPicker"
import { activeVariantCount, formatSchema, type ProductColor, type ProductData } from "@/lib/catalog-model"

export default function ProductVariants({ product, onChange, gradient }: {
  product: ProductData; onChange: (patch: Partial<ProductData>) => void; gradient: string
}) {
  const [size, setSize] = useState("")
  const [sizeError, setSizeError] = useState("")
  const [colorName, setColorName] = useState("")
  const [colorError, setColorError] = useState("")

  function addSize() {
    const value = Number(size)
    const format = `${value}ml`
    if (!size.trim() || !formatSchema.safeParse(format).success) { setSizeError("Enter a size greater than zero, with up to two decimals."); return }
    if (product.formats.some((entry) => entry.value === format)) { setSizeError("This size already exists."); return }
    if (product.formats.length >= 24) { setSizeError("You can add up to 24 sizes."); return }
    onChange({
      formats: [...product.formats, { value: format, enabled: false }].sort((a, b) => Number.parseFloat(a.value) - Number.parseFloat(b.value)),
      colors: product.colors.map((color) => ({ ...color, enabledFormats: [...color.enabledFormats, format] })),
    })
    setSize(""); setSizeError("")
  }
  function changeColor(id: string, patch: Partial<ProductColor>) {
    onChange({ colors: product.colors.map((color) => color.id === id ? { ...color, ...patch } : color) })
  }
  function addColor() {
    const name = colorName.trim()
    if (!name || name.length > 60) { setColorError("Enter a color name."); return }
    if (product.colors.some((color) => color.name.toLowerCase() === name.toLowerCase())) { setColorError("This color already exists."); return }
    if (product.colors.length >= 24) { setColorError("You can add up to 24 colors."); return }
    onChange({ colors: [...product.colors, {
      id: crypto.randomUUID(), name, swatch: "#333333",
      image: product.colors.length === 0 ? product.heroImage : "",
      enabledFormats: product.formats.map((format) => format.value),
    }] })
    setColorName(""); setColorError("")
  }

  return <Card className="rounded-xl shadow-none">
    <CardHeader className="border-b px-5 py-5"><div className="flex items-start justify-between gap-3">
      <div><h2 className="text-[17px] font-semibold tracking-tight">Sizes & colors</h2><p className="mt-1 text-xs leading-5 text-muted-foreground">Control availability for each size and color combination.</p></div>
      <span className="whitespace-nowrap rounded-full bg-[#edf3e6] px-2.5 py-1 text-xs font-medium text-[#426139]">{activeVariantCount(product)} available</span>
    </div></CardHeader>
    <CardContent className="space-y-5 px-5 py-5">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[110px] flex-1 space-y-1.5"><Label htmlFor="new-size">Add size (ml)</Label><Input id="new-size" inputMode="decimal" type="number" step="0.01" min="0.01" max="99.99" placeholder="e.g. 3" value={size} onChange={(e) => { setSize(e.target.value); setSizeError("") }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSize() } }} /></div>
        <Button type="button" variant="outline" onClick={addSize}><Plus />Add size</Button>
      </div>
      {sizeError && <p role="alert" className="text-xs text-red-700">{sizeError}</p>}
      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader><TableRow className="bg-[#f3f5f0] hover:bg-[#f3f5f0]">
            <TableHead className="whitespace-nowrap">Size</TableHead><TableHead className="whitespace-nowrap">Enabled</TableHead>
            {product.colors.map((color) => <TableHead key={color.id} className="min-w-[82px]"><span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-full border border-black/10" style={{ backgroundColor: color.swatch }} />{color.name || "Color"}</span></TableHead>)}
            <TableHead className="w-10"><span className="sr-only">Remove</span></TableHead>
          </TableRow></TableHeader>
          <TableBody>{product.formats.length ? product.formats.map((format) => <TableRow key={format.value}>
            <TableCell className="whitespace-nowrap font-medium">{format.value.replace("ml", " ml")}</TableCell>
            <TableCell><Switch aria-label={`Enable ${format.value}`} checked={format.enabled} onCheckedChange={(enabled) => onChange({
              formats: product.formats.map((entry) => entry.value === format.value ? { ...entry, enabled } : entry),
            })} className="data-[state=checked]:bg-[#218455]" /></TableCell>
            {product.colors.map((color) => <TableCell key={color.id}>
              <Switch aria-label={`Enable ${color.name} ${format.value}`} checked={format.enabled && color.enabledFormats.includes(format.value)} disabled={!format.enabled}
                onCheckedChange={(enabled) => changeColor(color.id, {
                  enabledFormats: enabled ? [...new Set([...color.enabledFormats, format.value])] : color.enabledFormats.filter((value) => value !== format.value),
                })} className="data-[state=checked]:bg-[#218455]" />
            </TableCell>)}
            <TableCell><Button aria-label={`Remove size ${format.value}`} type="button" variant="ghost" size="icon" className="size-7 text-muted-foreground" onClick={() => onChange({
              formats: product.formats.filter((entry) => entry.value !== format.value),
              colors: product.colors.map((color) => ({ ...color, enabledFormats: color.enabledFormats.filter((value) => value !== format.value) })),
            })}><X /></Button></TableCell>
          </TableRow>) : <TableRow><TableCell colSpan={3 + product.colors.length} className="py-6 text-center text-sm text-muted-foreground">Add a size to configure availability.</TableCell></TableRow>}</TableBody>
        </Table>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">Disabling a size also disables every color in that size. The individual color settings are retained if you enable it again.</p>
      <div className="border-t pt-5">
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[130px] flex-1 space-y-1.5"><Label htmlFor="new-color">Add color</Label><Input id="new-color" placeholder="e.g. Ivory" value={colorName} onChange={(e) => { setColorName(e.target.value); setColorError("") }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addColor() } }} /></div>
          <Button type="button" variant="outline" onClick={addColor}><Plus />Add color</Button>
        </div>
        {colorError && <p role="alert" className="mt-2 text-xs text-red-700">{colorError}</p>}
        {product.colors.length === 0 && <p className="mt-3 text-xs text-muted-foreground">Single-color products can use one hero image. Add colors when customers can choose different finishes.</p>}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {product.colors.map((color) => <div key={color.id} className="min-w-0 space-y-3 rounded-xl border p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <input type="color" aria-label={`Swatch for ${color.name || "color"}`} className="size-9 shrink-0 cursor-pointer rounded-md border bg-white p-1" value={color.swatch} onChange={(e) => changeColor(color.id, { swatch: e.target.value })} />
                <Input aria-label={`Color name ${color.id}`} maxLength={60} value={color.name} onChange={(e) => changeColor(color.id, { name: e.target.value })} />
              </div>
              <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0 text-muted-foreground" aria-label={`Remove ${color.name} color`} onClick={() => onChange({
                colors: product.colors.filter((entry) => entry.id !== color.id),
                ...(product.colors.length === 1 && !product.heroImage ? { heroImage: color.image } : {}),
              })}><Trash2 /></Button>
            </div>
            <MediaField label={`${color.name || "Color"} hero`} kind="hero" value={color.image} gradient={gradient} onChange={(image) => changeColor(color.id, { image })} />
          </div>)}
        </div>
      </div>
    </CardContent>
  </Card>
}
