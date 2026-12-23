"use client"

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { useCatalog } from "@/components/CatalogProvider"
import { calculateBasketPricing, MAX_ORDER_QUANTITY, volumeDiscountPercent } from "@/lib/pricing"
import { isPaymentSample, productHeroImage, productPriceCents, resolveVariant, type StoreProduct } from "@/lib/storeCatalog"

export type CartItem = {
  id: string
  slug: string
  name: string
  image: string
  format: string
  color?: string
  colorId?: string
  unitPrice: number
  quantity: number
}

type AddCartItem = Omit<CartItem, "quantity">
type PricedItem = CartItem & {
  available: boolean
  discountPercent?: number | null
  priceCents: number
  pricing?: ReturnType<typeof calculateBasketPricing>["lines"][number]
}

type CartContextValue = {
  items: PricedItem[]
  totalItems: number
  regularQuantity: number
  paymentTest: boolean
  minimumOrderQuantity: number | null
  itemsToMinimum: number | null
  unavailableCount: number
  overQuantityLimit: boolean
  baseSubtotal: number
  volumeSubtotal: number
  volumeSavings: number
  volumeDiscountPercent: number
  permanentDiscount: number
  total: number
  isBasketOpen: boolean
  setBasketOpen: (open: boolean) => void
  addItem: (item: AddCartItem, quantity: number) => boolean
  updateQuantity: (id: string, quantity: number) => void
  removeItem: (id: string) => void
  clearBasket: () => void
}

const STORAGE_KEY = "aura-basket-v1"
const CartContext = createContext<CartContextValue | null>(null)

function clampQuantity(quantity: number) {
  return Math.min(MAX_ORDER_QUANTITY, Math.max(1, Math.round(quantity)))
}

function isCartItem(value: unknown): value is CartItem {
  if (!value || typeof value !== "object") return false
  const item = value as Partial<CartItem>
  return (
    typeof item.id === "string" && typeof item.slug === "string" &&
    typeof item.name === "string" && typeof item.image === "string" &&
    typeof item.format === "string" &&
    (item.color === undefined || typeof item.color === "string") &&
    (item.colorId === undefined || typeof item.colorId === "string") &&
    typeof item.unitPrice === "number" && Number.isFinite(item.unitPrice) &&
    typeof item.quantity === "number" && Number.isFinite(item.quantity)
  )
}

function selectedColorId(item: CartItem | AddCartItem) {
  // Existing baskets stored the stable color ID in the composite cart ID.
  return item.colorId ?? (item.id.split(":").length === 3 ? item.id.split(":")[2] : undefined)
}

function resolveCartItem(item: CartItem, product?: StoreProduct): PricedItem {
  const variant = product && resolveVariant(product, item.format, selectedColorId(item), item.color)
  if (!product || !variant) return { ...item, available: false, priceCents: Math.round(item.unitPrice * 100) }
  return {
    ...item, available: true, name: product.name, color: variant.color?.name,
    colorId: variant.color?.id, format: variant.format,
    image: variant.color?.image ?? productHeroImage(product),
    priceCents: productPriceCents(product), unitPrice: productPriceCents(product) / 100,
    discountPercent: product.discountPercent,
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { products, settings, refreshCatalog } = useCatalog()
  const [storedItems, setStoredItems] = useState<CartItem[]>([])
  const [isBasketOpen, setBasketOpen] = useState(false)
  const [isHydrated, setIsHydrated] = useState(false)

  useEffect(() => {
    try {
      const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]")
      if (Array.isArray(parsed)) {
        setStoredItems(parsed.filter(isCartItem).filter((item) => !isPaymentSample(item.slug)).map((item) => ({
          ...item, quantity: clampQuantity(item.quantity),
        })))
      }
    } catch { /* An unreadable basket can be rebuilt. */ }
    finally { setIsHydrated(true) }
  }, [])

  useEffect(() => {
    if (!isHydrated) return
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(storedItems)) } catch { /* Storage may be unavailable. */ }
  }, [isHydrated, storedItems])

  useEffect(() => {
    if (isBasketOpen) void refreshCatalog()
  }, [isBasketOpen, refreshCatalog])

  const value = useMemo<CartContextValue>(() => {
    const bySlug = new Map(products.map((product) => [product.slug, product]))
    const items = storedItems.map((item) => resolveCartItem(item, bySlug.get(item.slug)))
    const availableItems = items.filter((item) => item.available)
    const { pricing, lines, regularQuantity, paymentTest } = calculateBasketPricing(availableItems)
    const minimumOrderQuantity = settings?.minimumOrderQuantity ?? null
    const itemsToMinimum = paymentTest ? 0 : minimumOrderQuantity === null ? null : Math.max(0, minimumOrderQuantity - regularQuantity)
    const byId = new Map(availableItems.map((item, index) => [item.id, lines[index]]))

    const addItem = (item: AddCartItem, quantity: number) => {
      const resolved = resolveCartItem({ ...item, quantity: clampQuantity(quantity) }, bySlug.get(item.slug))
      if (!resolved.available) return false
      const { slug, format, colorId } = resolved
      const canonicalId = [slug, format, colorId].filter(Boolean).join(":")
      setStoredItems((current) => {
        const existing = current.find((entry) => {
          const latest = resolveCartItem(entry, bySlug.get(entry.slug))
          return latest.available && latest.slug === slug && latest.format === format && latest.colorId === colorId
        })
        if (!existing) return [...current, { ...resolved, id: canonicalId }]
        return current.map((entry) => entry.id === existing.id
          ? { ...entry, quantity: clampQuantity(entry.quantity + resolved.quantity) } : entry)
      })
      setBasketOpen(true)
      return true
    }

    const totalItems = items.reduce((total, item) => total + item.quantity, 0)
    return {
      items: items.map((item) => ({ ...item, pricing: byId.get(item.id) })),
      totalItems, regularQuantity, paymentTest, minimumOrderQuantity, itemsToMinimum,
      unavailableCount: items.length - availableItems.length,
      overQuantityLimit: totalItems > MAX_ORDER_QUANTITY,
      baseSubtotal: pricing.baseSubtotal, volumeSubtotal: pricing.volumeSubtotal,
      volumeSavings: pricing.volumeSavings, volumeDiscountPercent: volumeDiscountPercent(regularQuantity),
      permanentDiscount: pricing.permanentDiscount, total: pricing.total,
      isBasketOpen, setBasketOpen, addItem,
      updateQuantity: (id, quantity) => setStoredItems((current) =>
        current.map((item) => item.id === id ? { ...item, quantity: clampQuantity(quantity) } : item)),
      removeItem: (id) => setStoredItems((current) => current.filter((item) => item.id !== id)),
      clearBasket: () => setStoredItems([]),
    }
  }, [isBasketOpen, storedItems, products, settings])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const context = useContext(CartContext)
  if (!context) throw new Error("useCart must be used within CartProvider")
  return context
}
