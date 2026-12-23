"use client"

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import type { StoreProduct } from "@/lib/storeCatalog"
import { isMinimumOrderQuantity, type StoreSettings } from "@/lib/store-settings"

const CatalogContext = createContext<{
  products: StoreProduct[]
  settings: StoreSettings | null
  refreshCatalog: () => Promise<boolean>
} | null>(null)

export function CatalogProvider({ initialProducts, initialSettings, children }: { initialProducts: StoreProduct[]; initialSettings: StoreSettings | null; children: ReactNode }) {
  const [products, setProducts] = useState(initialProducts)
  const [settings, setSettings] = useState(initialSettings)
  const inFlight = useRef<Promise<boolean> | null>(null)
  useEffect(() => setProducts(initialProducts), [initialProducts])
  useEffect(() => setSettings(initialSettings), [initialSettings])
  const refreshCatalog = useCallback(() => {
    if (inFlight.current) return inFlight.current
    const catalogRequest = fetch("/api/catalog", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) return null
      const products: unknown = await response.json()
      return Array.isArray(products) ? products as StoreProduct[] : null
    }).catch(() => null)
    const settingsRequest = fetch("/api/store-settings", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) return null
      const minimumOrderQuantity: unknown = (await response.json())?.minimumOrderQuantity
      return isMinimumOrderQuantity(minimumOrderQuantity) ? { minimumOrderQuantity } : null
    }).catch(() => null)
    inFlight.current = Promise.all([catalogRequest, settingsRequest]).then(([nextProducts, nextSettings]) => {
      if (nextProducts) setProducts(nextProducts)
      setSettings(nextSettings)
      return nextProducts !== null && nextSettings !== null
    }).finally(() => { inFlight.current = null })
    return inFlight.current
  }, [])
  useEffect(() => {
    const refreshVisible = () => {
      if (document.visibilityState === "visible") void refreshCatalog()
    }
    window.addEventListener("focus", refreshVisible)
    document.addEventListener("visibilitychange", refreshVisible)
    return () => {
      window.removeEventListener("focus", refreshVisible)
      document.removeEventListener("visibilitychange", refreshVisible)
    }
  }, [refreshCatalog])
  return <CatalogContext.Provider value={{ products, settings, refreshCatalog }}>{children}</CatalogContext.Provider>
}

export function useCatalog() {
  const catalog = useContext(CatalogContext)
  if (!catalog) throw new Error("The storefront catalog is not available.")
  return catalog
}
