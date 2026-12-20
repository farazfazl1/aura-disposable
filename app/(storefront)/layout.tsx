import type { ReactNode } from "react"
import AgeGate from "@/components/AgeGate"
import { CatalogProvider } from "@/components/CatalogProvider"
import { CartProvider } from "@/components/cart/CartProvider"
import BasketDrawer from "@/components/cart/BasketDrawer"
import { readPublicCatalog } from "@/lib/server/catalog"

export default async function StorefrontLayout({ children }: { children: ReactNode }) {
  // Verification and payment status lookups can run during a catalog outage.
  const catalog = await readPublicCatalog().catch(() => [])
  return (
    <>
      <AgeGate />
      <div id="aura-site-shell">
        <CatalogProvider initialProducts={catalog}>
          <CartProvider>
            {children}
            <BasketDrawer />
          </CartProvider>
        </CatalogProvider>
      </div>
    </>
  )
}
