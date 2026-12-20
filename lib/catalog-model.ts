import { z } from "zod"
import {
  STORE_PRODUCTS,
  productFormats,
  productHeroImage,
  productListingImage,
  productPriceCents,
  splitToTags,
  type StoreProduct,
} from "@/lib/storeCatalog"

export const productStatuses = ["draft", "active", "inactive", "archived"] as const
export const storefrontStatuses = ["active", "inactive"] as const
export const categories = ["indica", "sativa", "hybrid"] as const
export const mediaKinds = ["listing", "hero"] as const
// Leave space for multipart and base64 overhead within Netlify's binary upload limit.
export const MAX_IMAGE_MB = 4
export const MAX_IMAGE_BYTES = MAX_IMAGE_MB * 1024 * 1024

export const formatSchema = z.string().regex(/^(?:[1-9]\d?(?:\.\d{1,2})?|0\.\d{1,2})ml$/)
  .refine((value) => Number.parseFloat(value) > 0 && !/\.\d*0ml$/.test(value), "Enter a valid size in ml.")
const tagList = z.array(z.string().trim().min(1).max(80)).max(30)
const imagePath = z.string().max(512)
const colorSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,80}$/),
  name: z.string().trim().min(1).max(60),
  swatch: z.string().regex(/^#[0-9a-f]{6}$/i),
  image: imagePath,
  enabledFormats: z.array(formatSchema).max(24),
})

export const productDataSchema = z.object({
  name: z.string().trim().min(1, "Enter a product name.").max(100),
  type: z.enum(categories),
  status: z.enum(productStatuses),
  description: z.string().trim().max(6000),
  taste: tagList,
  effects: tagList,
  terpenes: tagList,
  priceCents: z.number().int().min(1).max(10_000_000),
  discountPercent: z.number().min(0).max(100).refine(
    (value) => Math.abs(value * 100 - Math.round(value * 100)) < 0.000001,
    "Use at most two decimal places.",
  ).nullable(),
  listingImage: imagePath,
  heroImage: imagePath,
  formats: z.array(z.object({ value: formatSchema, enabled: z.boolean() })).max(24),
  colors: z.array(colorSchema).max(24),
}).superRefine((product, context) => {
  const error = (path: (string | number)[], message: string) =>
    context.addIssue({ code: z.ZodIssueCode.custom, path, message })
  const formats = product.formats.map((format) => format.value)
  if (new Set(formats).size !== formats.length) error(["formats"], "Each size must be unique.")
  if (new Set(product.colors.map((color) => color.id)).size !== product.colors.length) {
    error(["colors"], "Each color must have a unique ID.")
  }
  if (new Set(product.colors.map((color) => color.name.toLowerCase())).size !== product.colors.length) {
    error(["colors"], "Color names must be unique.")
  }
  for (const [index, color] of product.colors.entries()) {
    if (new Set(color.enabledFormats).size !== color.enabledFormats.length ||
        color.enabledFormats.some((format) => !formats.includes(format))) {
      error(["colors", index, "enabledFormats"], "Select sizes defined for this product.")
    }
  }
  if (isStorefrontStatus(product.status)) {
    if (!product.description) error(["description"], "Add a product description before publishing.")
    if (!product.listingImage) error(["listingImage"], "Choose a listing cover before publishing.")
    if (!product.formats.length) error(["formats"], "Add at least one size before publishing.")
    if (!product.colors.length && !product.heroImage) error(["heroImage"], "Upload a transparent hero image.")
    for (const [index, color] of product.colors.entries()) {
      if (!color.image) error(["colors", index, "image"], `Upload a transparent hero image for ${color.name}.`)
    }
  }
})

export type ProductData = z.infer<typeof productDataSchema>
export type ProductStatus = ProductData["status"]
export type ProductCategory = ProductData["type"]
export type ProductColor = ProductData["colors"][number]
export type MediaKind = typeof mediaKinds[number]
export type ProductRecord = ProductData & {
  id: string
  slug: string
  revision: number
  createdAt: string
  updatedAt: string
}

export type MediaAsset = {
  key: string
  path: string
  name: string
  kind: MediaKind
  width: number
  height: number
  mime: string
  createdAt: string
}

export function isStorefrontStatus(status: ProductStatus): status is typeof storefrontStatuses[number] {
  return status === "active" || status === "inactive"
}

export function newProductData(): ProductData {
  return {
    name: "", type: "sativa", status: "draft", description: "",
    taste: [], effects: [], terpenes: [], priceCents: 4000, discountPercent: null,
    listingImage: "", heroImage: "", formats: [
      { value: "1ml", enabled: false }, { value: "2ml", enabled: true },
    ], colors: [],
  }
}

export function productData(record: ProductRecord): ProductData {
  return productDataSchema.parse(record)
}

export function slugForName(name: string) {
  return name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 64).replace(/-+$/g, "") || "product"
}

export function activeVariantCount(product: ProductData) {
  return product.formats.filter((format) => format.enabled).reduce((count, format) =>
    count + (product.colors.length
      ? product.colors.filter((color) => color.enabledFormats.includes(format.value)).length
      : 1), 0)
}

export function toStoreProduct(record: ProductRecord): StoreProduct {
  const original = STORE_PRODUCTS.find((entry) => entry.slug === record.slug)
  const active = record.status === "active"
  const hero = record.colors.find((color) =>
    record.formats.some((format) => format.enabled && color.enabledFormats.includes(format.value)))?.image
    || record.colors[0]?.image || record.heroImage
  return {
    slug: record.slug,
    name: record.name,
    type: record.type,
    status: active ? "active" : "inactive",
    grade: original?.grade ?? "Premium Grade",
    image: hero,
    gallery: original?.gallery ?? [],
    heroImage: hero,
    listingImage: record.listingImage,
    flavor: record.taste.join(" • "),
    effects: record.effects.join(" • "),
    size: record.formats.map((format) => format.value).join(" • "),
    // Older storefronts also understand disabled formats. Keep the saved
    // variant settings in the admin record so reactivation restores them.
    formats: active ? record.formats : record.formats.map((format) => ({ ...format, enabled: false })),
    price: `$${(record.priceCents / 100).toFixed(record.priceCents % 100 ? 2 : 0)}`,
    priceCents: record.priceCents,
    discountPercent: record.discountPercent,
    description: record.description,
    overview: original?.overview ?? "",
    experience: original?.experience ?? "",
    finish: original?.finish ?? "",
    notes: original?.notes ?? [],
    specs: [
      ...(record.terpenes.length ? [{ label: "Terpenes", value: record.terpenes.join(" • ") }] : []),
      ...(original?.specs.filter((spec) => spec.label.toLowerCase() !== "terpenes") ?? []),
    ],
    colors: active ? record.colors : record.colors.map((color) => ({ ...color, enabledFormats: [] })),
  }
}

export function publishedProducts(records: ProductRecord[]) {
  // The payment verification item intentionally remains outside the editable catalog.
  return [
    STORE_PRODUCTS[0],
    ...records.filter((record) => isStorefrontStatus(record.status)).map(toStoreProduct),
  ]
}

export function seedProducts(): ProductRecord[] {
  return STORE_PRODUCTS.filter((product) => product.type !== "sample").map((product, index) => {
    const formats = productFormats(product)
    const terpenes = product.specs.find((spec) => spec.label.toLowerCase() === "terpenes")
    return {
      id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
      slug: product.slug,
      revision: 1,
      createdAt: "2026-12-19T00:00:00.000Z",
      updatedAt: "2026-12-19T00:00:00.000Z",
      name: product.name,
      type: product.type as ProductCategory,
      status: "active",
      description: product.description,
      taste: splitToTags(product.flavor),
      effects: splitToTags(product.effects),
      terpenes: terpenes ? splitToTags(terpenes.value) : [],
      priceCents: productPriceCents(product),
      discountPercent: null,
      listingImage: productListingImage(product),
      heroImage: productHeroImage(product),
      formats,
      colors: (product.colors ?? []).map((color) => ({
        ...color,
        enabledFormats: formats.map((format) => format.value),
      })),
    }
  })
}
