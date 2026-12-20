"use client"

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import type { StoreProduct } from "@/lib/storeCatalog"

const CatalogContext = createContext<{
  products: StoreProduct[]
  refreshCatalog: () => Promise<boolean>
} | null>(null)

export function CatalogProvider({ initialProducts, children }: { initialProducts: StoreProduct[]; children: ReactNode }) {
  const [products, setProducts] = useState(initialProducts)
  const inFlight = useRef<Promise<boolean> | null>(null)
  useEffect(() => setProducts(initialProducts), [initialProducts])
  const refreshCatalog = useCallback(() => {
    if (inFlight.current) return inFlight.current
    inFlight.current = fetch("/api/catalog", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) return false
      setProducts(await response.json() as StoreProduct[])
      return true
    }).catch(() => false).finally(() => { inFlight.current = null })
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
  return <CatalogContext.Provider value={{ products, refreshCatalog }}>{children}</CatalogContext.Provider>
}

export function useCatalog() {
  const catalog = useContext(CatalogContext)
  if (!catalog) throw new Error("The storefront catalog is not available.")
  return catalog
}
