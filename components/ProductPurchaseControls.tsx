"use client"

import { useState } from "react"
import { Minus, Plus, ShoppingBag } from "lucide-react"
import { useCart } from "@/components/cart/CartProvider"
import { useCatalog } from "@/components/CatalogProvider"
import { useProductColor } from "@/components/ProductColorProvider"
import {
  calculateBasketPricing, effectiveDiscount, MAX_ORDER_QUANTITY, quantityUnitPriceCents,
} from "@/lib/pricing"
import { minimumOrderMessage } from "@/lib/store-settings"
import {
  firstAvailableVariant, isProductFormatAvailable, isProductVariantAvailable, productFormats, productHeroImage,
  productPriceCents, type StoreProduct,
} from "@/lib/storeCatalog"

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
})

export default function ProductPurchaseControls({ product }: { product: StoreProduct }) {
  const { addItem } = useCart()
  const { products, settings } = useCatalog()
  const productColor = useProductColor()
  const [quantity, setQuantity] = useState(1)
  const [addError, setAddError] = useState("")
  const { slug, name, price } = product
  const formats = productFormats(product).map(({ value }) => value)
  const firstVariant = firstAvailableVariant(product)
  const [selectedFormat, setSelectedFormat] = useState(firstVariant?.format ?? "")
  const activeFormat = isProductFormatAvailable(product, selectedFormat) ? selectedFormat : firstVariant?.format ?? ""
  const selectedColor = productColor?.selectedColor
  const currentProduct = products.find((entry) => entry.slug === slug)
  const inStock = Boolean(firstVariant && currentProduct && firstAvailableVariant(currentProduct))
  const canPurchase = Boolean(inStock && activeFormat && currentProduct &&
    isProductVariantAvailable(product, activeFormat, selectedColor?.id) &&
    isProductVariantAvailable(currentProduct, activeFormat, selectedColor?.id))
  const paymentSample = product.type === "sample"
  const priceCents = productPriceCents(product)
  const discount = effectiveDiscount(product.discountPercent)
  const { pricing: orderPricing, lines } = calculateBasketPricing([{ slug, quantity, priceCents, discountPercent: product.discountPercent }])
  const tierPrice = lines[0].unitPriceCents / 100
  const bulkSavings = orderPricing.volumeSavings

  const decrease = () => setQuantity((current) => Math.max(1, current - 1))
  const increase = () => setQuantity((current) => Math.min(MAX_ORDER_QUANTITY, current + 1))

  const selectFormat = (format: string) => {
    setSelectedFormat(format)
    if (product.colors?.length && !isProductVariantAvailable(product, format, selectedColor?.id)) {
      const color = product.colors.find((option) => isProductVariantAvailable(product, format, option.id))
      if (color) productColor?.selectColor(color.id)
    }
  }

  const addToBasket = () => {
    if (!canPurchase) return
    const added = addItem({
      id: [slug, activeFormat, selectedColor?.id].filter(Boolean).join(":"),
      slug, name, image: selectedColor?.image ?? productHeroImage(product),
      format: activeFormat, color: selectedColor?.name, colorId: selectedColor?.id,
      unitPrice: priceCents / 100,
    }, quantity)
    setAddError(added ? "" : "This combination has changed. Refresh the product page and select it again.")
  }

  return (
    <div className="mt-8 border-t border-white/20 pt-6">
      {paymentSample ? (
        <p className="mb-5 text-sm font-semibold text-white">{price} per sample</p>
      ) : (
        <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          {!inStock && <span className="rounded-full border border-white/35 bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] text-white">Out of stock</span>}
          {inStock && discount > 0 && <span className="rounded-full bg-white px-3 py-1 text-[10px] font-black uppercase tracking-[0.16em] text-[#17201b]">
            {discount}% off
          </span>}
          <p className="text-sm font-semibold text-white">
            {price} {inStock && discount > 0 && <span className="font-normal uppercase tracking-[0.08em] text-white/65">DISCOUNT APPLIED AT CHECKOUT</span>}
          </p>
        </div>
      )}
      <fieldset>
        <legend className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/65">{paymentSample ? "Format" : "Choose size"}</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {formats.map((format) => {
            const isAvailable = Boolean(inStock && currentProduct && isProductFormatAvailable(product, format) && isProductFormatAvailable(currentProduct, format))
            const isSelected = isAvailable && activeFormat === format

            return (
              <button
                key={format}
                type="button"
                aria-pressed={isSelected}
                aria-label={paymentSample ? format : isAvailable ? `${format} size` : `${format} size unavailable`}
                disabled={!isAvailable}
                onClick={() => selectFormat(format)}
                className={`min-w-[5.75rem] rounded-full border px-4 py-2.5 text-xs font-bold uppercase tracking-[0.08em] transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-transparent ${
                  !isAvailable
                    ? "cursor-not-allowed border-white/15 bg-white/[0.04] text-white/35 line-through"
                    : isSelected
                    ? "border-white bg-white text-[#17201b] shadow-[0_8px_24px_rgba(0,0,0,0.12)]"
                    : "border-white/35 bg-white/10 text-white hover:border-white/65 hover:bg-white/15"
                }`}
              >
                {format}
              </button>
            )
          })}
        </div>
        {!paymentSample && <p className="mt-2 text-[11px] font-medium text-white/55">Unavailable sizes remain visible for reference.</p>}
      </fieldset>

      {productColor && productColor.colors.length > 1 ? (
        <fieldset className="mt-5">
          <legend className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/65">Choose color</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {productColor.colors.map((color) => {
              const isSelected = productColor.selectedColor?.id === color.id
              const available = Boolean(inStock && currentProduct && isProductVariantAvailable(product, activeFormat, color.id) && isProductVariantAvailable(currentProduct, activeFormat, color.id))

              return (
                <button
                  key={color.id}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`${color.name} color${available ? "" : " unavailable"}`}
                  disabled={!available}
                  onClick={() => productColor.selectColor(color.id)}
                  className={`inline-flex min-h-11 items-center gap-2.5 rounded-full border px-3.5 py-2 text-xs font-bold transition duration-200 disabled:opacity-40 disabled:cursor-not-allowed disabled:line-through focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-transparent ${
                    isSelected
                      ? "border-white bg-white text-[#17201b] shadow-[0_8px_24px_rgba(0,0,0,0.12)]"
                      : "border-white/35 bg-white/10 text-white hover:border-white/65 hover:bg-white/15"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-6 w-6 rounded-full border border-black/20 shadow-[inset_0_0_0_2px_rgba(255,255,255,0.22)]"
                    style={{ backgroundColor: color.swatch }}
                  />
                  {color.name}
                </button>
              )
            })}
          </div>
        </fieldset>
      ) : null}

      <div className="mt-5 grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)]">
        <div className="flex h-12 items-center justify-between rounded-full border border-white/35 bg-white/10 p-1 text-white backdrop-blur-sm sm:w-[148px]">
          <button
            type="button"
            onClick={decrease}
            disabled={!canPurchase || quantity <= 1}
            className="flex h-10 w-10 items-center justify-center rounded-full transition duration-150 hover:bg-white/15 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
            aria-label={`Decrease ${name} quantity`}
          >
            <Minus size={17} aria-hidden="true" />
          </button>
          <output className="min-w-10 text-center text-base font-black" aria-live="polite" aria-label="Selected quantity">
            {quantity}
          </output>
          <button
            type="button"
            onClick={increase}
            disabled={!canPurchase || quantity >= MAX_ORDER_QUANTITY}
            className="flex h-10 w-10 items-center justify-center rounded-full transition duration-150 hover:bg-white/15 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
            aria-label={`Increase ${name} quantity`}
          >
            <Plus size={17} aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={addToBasket}
          disabled={!canPurchase}
          className="group inline-flex min-h-12 w-full items-center justify-between gap-4 rounded-full bg-white px-5 py-3 text-sm font-bold text-[#17201b] shadow-[0_12px_32px_rgba(22,25,23,0.14)] transition duration-200 hover:-translate-y-0.5 hover:bg-[#f4f1ea] hover:shadow-[0_16px_36px_rgba(22,25,23,0.2)] active:translate-y-0 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-transparent disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0 disabled:hover:bg-white"
        >
          <span className="inline-flex items-center gap-2">
            <ShoppingBag size={18} aria-hidden="true" />
            {canPurchase ? "Add to basket" : "Currently unavailable"}
          </span>
          <span className="rounded-full bg-[#17201b] px-3 py-1.5 text-xs text-white">
            {canPurchase ? currency.format(orderPricing.total) : "—"}
          </span>
        </button>
      </div>

      {addError && <p role="alert" className="mt-3 text-xs font-semibold text-white">{addError}</p>}
      {!paymentSample && canPurchase && <>
      <p className="mt-4 text-xs leading-5 text-white/70">
        <span className="font-bold text-white">
          {quantity.toLocaleString("en-US")} {quantity === 1 ? "vape" : "vapes"} at {currency.format(tierPrice)} each
        </span>{" "}
        = {currency.format(orderPricing.volumeSubtotal)}{discount > 0 && <> , then {discount}% off (−{currency.format(orderPricing.permanentDiscount)})</>} ={" "}
        <span className="font-bold text-white">{currency.format(orderPricing.total)}</span>.
        {quantity < 5 && (
          <>
            {" "}Bulk pricing starts at 5+ ({currency.format(quantityUnitPriceCents(priceCents, 5) / 100)} each) and reaches{" "}
            {currency.format(quantityUnitPriceCents(priceCents, 1000) / 100)} each at 1,000+.
          </>
        )}
        {quantity >= 5 && bulkSavings > 0 && (
          <> Quantity pricing saves another {currency.format(bulkSavings)} before product discounts.</>
        )}
      </p>
      <p className="mt-2 text-[11px] font-bold uppercase tracking-[0.1em] text-white/55">
        {settings ? minimumOrderMessage(settings.minimumOrderQuantity) : "Order minimum is confirmed at checkout."}
      </p>
      </>}
    </div>
  )
}
