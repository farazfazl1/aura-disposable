import type { ReactNode } from "react"
import AgeGate from "@/components/AgeGate"
import { CatalogProvider } from "@/components/CatalogProvider"
import { CartProvider } from "@/components/cart/CartProvider"
import BasketDrawer from "@/components/cart/BasketDrawer"
import MinimumOrderBar from "@/components/cart/MinimumOrderBar"
import { readPublicCatalog } from "@/lib/server/catalog"
import { readPublicStoreSettings } from "@/lib/server/store-settings"

export default async function StorefrontLayout({ children }: { children: ReactNode }) {
  // Verification and payment status lookups can run during a catalog outage.
  const [catalog, settings] = await Promise.all([
    readPublicCatalog().catch(() => []),
    readPublicStoreSettings().catch(() => null),
  ])
  return (
    <>
      <AgeGate />
      <div id="aura-site-shell">
        <CatalogProvider initialProducts={catalog} initialSettings={settings}>
          <CartProvider>
            {children}
            <MinimumOrderBar />
            <BasketDrawer />
          </CartProvider>
        </CatalogProvider>
      </div>
    </>
  )
}
