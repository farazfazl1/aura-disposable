"use client"

import { ShoppingBag } from "lucide-react"
import { usePathname } from "next/navigation"
import { useCart } from "@/components/cart/CartProvider"

export default function MinimumOrderBar() {
  const pathname = usePathname()
  const { minimumOrderQuantity, isBasketOpen } = useCart()
  const isShoppingPage = pathname === "/" || pathname === "/store" || pathname.startsWith("/store/")

  if (!isShoppingPage || minimumOrderQuantity === null) return null

  return (
    <p role="status" aria-atomic="true" className={`aura-minimum-order text-sm font-medium ${isBasketOpen ? "invisible" : ""}`}>
      <ShoppingBag size={16} strokeWidth={1.5} aria-hidden="true" />
      Minimum order{" "}
      <strong className="border-l border-[var(--aura-line)] pl-2 font-semibold tabular-nums text-[var(--aura-green)]">
        {minimumOrderQuantity.toLocaleString("en-US")} {minimumOrderQuantity === 1 ? "vape" : "vapes"}
      </strong>
    </p>
  )
}
