"use client"

import { useState, type FormEvent } from "react"
import { Loader2, Minus, Plus, Save } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useToast } from "@/hooks/use-toast"
import { adminRequest, useAdminQuery } from "@/components/admin/admin-api"
import { ErrorState, LoadingState, PageHeading } from "@/components/admin/admin-ui"
import { MAX_ORDER_QUANTITY } from "@/lib/pricing"
import { isMinimumOrderQuantity, type StoreSettingsRecord } from "@/lib/store-settings"

function SettingsForm({ settings, onSaved, reload }: {
  settings: StoreSettingsRecord
  onSaved: (settings: StoreSettingsRecord) => void
  reload: () => void
}) {
  const [value, setValue] = useState(String(settings.minimumOrderQuantity))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const { toast } = useToast()

  const quantity = Number(value)
  const valid = value.trim() !== "" && isMinimumOrderQuantity(quantity)
  const dirty = valid && quantity !== settings.minimumOrderQuantity

  function step(change: number) {
    const current = valid ? quantity : settings.minimumOrderQuantity
    setValue(String(Math.max(1, Math.min(MAX_ORDER_QUANTITY, current + change))))
    setError("")
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!dirty || saving) return
    setSaving(true)
    setError("")
    try {
      const updated = await adminRequest<StoreSettingsRecord>("/settings", {
        method: "PUT",
        body: JSON.stringify({ minimumOrderQuantity: quantity, revision: settings.revision }),
      })
      onSaved(updated)
      toast({ title: "Store settings saved", description: `Minimum order updated to ${updated.minimumOrderQuantity.toLocaleString("en-US")} ${updated.minimumOrderQuantity === 1 ? "item" : "items"}.` })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Unable to save the settings.")
    } finally {
      setSaving(false)
    }
  }

  return <Card className="max-w-[760px] rounded-xl shadow-none">
    <CardHeader className="border-b px-4 py-4 sm:px-5 sm:py-5">
      <h2 className="text-[17px] font-semibold tracking-tight">Checkout rules</h2>
      <p className="text-xs text-muted-foreground">Set the minimum quantity required to place an order.</p>
    </CardHeader>
    <CardContent className="px-4 py-5 sm:px-5">
      <form className="space-y-5" onSubmit={save}>
        {error && <ErrorState error={error} retry={reload} />}
        <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_180px] sm:items-start">
          <div className="min-w-0 space-y-2">
            <Label htmlFor="minimum-order-quantity">Minimum items per order</Label>
            <div className="flex max-w-[280px] items-center gap-2">
              <Button type="button" variant="outline" size="icon" className="size-11 shrink-0" aria-label="Decrease minimum quantity" disabled={saving || (valid && quantity <= 1)} onClick={() => step(-1)}><Minus /></Button>
              <Input id="minimum-order-quantity" aria-describedby="minimum-order-help" className="h-11 min-w-0 text-center text-base font-semibold tabular-nums" type="number" inputMode="numeric" min={1} max={MAX_ORDER_QUANTITY} step={1} required value={value} disabled={saving}
                onChange={(event) => { setValue(event.target.value); setError("") }} />
              <Button type="button" variant="outline" size="icon" className="size-11 shrink-0" aria-label="Increase minimum quantity" disabled={saving || (valid && quantity >= MAX_ORDER_QUANTITY)} onClick={() => step(1)}><Plus /></Button>
            </div>
            <p id="minimum-order-help" className="text-sm leading-6 text-muted-foreground">Customers can combine products, sizes and colors in the same basket. Enter 1 to allow single-item orders.</p>
          </div>
          <div className="rounded-lg border border-[#d5decf] bg-[#edf3e6] p-3.5 text-[#426139]">
            <p className="text-xs font-medium">Current minimum</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{settings.minimumOrderQuantity.toLocaleString("en-US")} <span className="text-sm font-medium">{settings.minimumOrderQuantity === 1 ? "item" : "items"}</span></p>
            <p className="mt-1.5 text-xs leading-5">Applies to new orders.</p>
          </div>
        </div>
        <div className="flex flex-col-reverse gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-xs text-muted-foreground">Last updated {new Date(settings.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
          <Button type="submit" className="h-11 w-full sm:w-auto" disabled={saving || !dirty}>{saving ? <Loader2 className="animate-spin" /> : <Save />}{saving ? "Saving…" : "Save changes"}</Button>
        </div>
      </form>
    </CardContent>
  </Card>
}

export default function Settings() {
  const { data, error, reload, setData } = useAdminQuery<StoreSettingsRecord>("/settings")
  return <div className="space-y-4 sm:space-y-6">
    <PageHeading title="Settings" description="Manage your storefront and checkout preferences." />
    {error && <ErrorState error={error} retry={reload} />}
    {data ? <SettingsForm key={data.revision} settings={data} onSaved={setData} reload={reload} /> : !error && <LoadingState label="Loading store settings…" />}
  </div>
}
