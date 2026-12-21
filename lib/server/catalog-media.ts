import { randomUUID } from "node:crypto"
import { MAX_IMAGE_BYTES, MAX_IMAGE_MB, seedProducts, type MediaAsset, type MediaKind, type ProductData } from "@/lib/catalog-model"
import { type AdminAccess, AdminError } from "@/lib/server/admin-auth"
import { localMedia, putLocalMedia } from "@/lib/server/local-data"

export const MEDIA_BUCKET = "aura-product-media"
export const mediaKeyPattern = /^[a-f0-9-]{36}\.(?:jpg|png|webp)$/
const mediaPrefix = "/api/catalog/media/"
const builtInHeroDimensions: Record<string, [number, number]> = {
  "blue-dream-full.png": [1086, 1448],
  "laughing-buddha.png": [1212, 1298],
  "laughing-buddha-ivory.png": [1145, 1374],
  "og.png": [1452, 1083],
}

export function builtInMedia(): MediaAsset[] {
  const assets = new Map<string, MediaAsset>()
  for (const product of seedProducts()) {
    const add = (path: string, name: string, kind: MediaKind) => {
      const file = path.split("/").pop()!
      const [width, height] = kind === "listing" ? [1254, 1254] : builtInHeroDimensions[file] ?? [1451, 1084]
      assets.set(path, {
        key: path, path, name, kind, width, height,
        mime: kind === "listing" ? "image/webp" : "image/png", createdAt: product.createdAt,
      })
    }
    add(product.listingImage, `${product.name} · Listing cover`, "listing")
    if (!product.colors.length) add(product.heroImage, `${product.name} · Hero`, "hero")
    for (const color of product.colors) add(color.image, `${product.name} · ${color.name}`, "hero")
  }
  return Array.from(assets.values())
}

export function assetFromRow(row: {
  key: string; name: string; kind: MediaKind; width: number; height: number; mime: string; created_at: string
}): MediaAsset {
  return { ...row, path: mediaPrefix + row.key, createdAt: row.created_at }
}

export async function listMedia(access: AdminAccess) {
  if (!access.database) return [...await localMedia(), ...builtInMedia()]
  const assets: MediaAsset[] = []
  for (let offset = 0; ; offset += 250) {
    const { data, error } = await access.database.from("aura_catalog_media")
      .select("key,name,kind,width,height,mime,created_at")
      .order("created_at", { ascending: false }).order("key")
      .range(offset, offset + 249)
    if (error) throw new AdminError("Unable to load the media library.", 503)
    assets.push(...(data ?? []).map(assetFromRow))
    if (!data || data.length < 250) return [...assets, ...builtInMedia()]
  }
}

export async function validateProductMedia(access: AdminAccess, product: ProductData) {
  const references = [
    { path: product.listingImage, kind: "listing" },
    { path: product.heroImage, kind: "hero" },
    ...product.colors.map((color) => ({ path: color.image, kind: "hero" })),
  ].filter((reference) => reference.path)
  const assets = await listMedia(access)
  for (const reference of references) {
    if (!assets.some((asset) => asset.path === reference.path && asset.kind === reference.kind)) {
      throw new AdminError(reference.kind === "hero"
        ? "Choose a validated transparent PNG or WebP for the product hero."
        : "Choose a listing cover from the media library.")
    }
  }
}

export async function prepareImage(file: File, kind: MediaKind) {
  if (!file.size || file.size > MAX_IMAGE_BYTES) throw new AdminError(`Choose an image up to ${MAX_IMAGE_MB} MB.`)
  const bytes = Buffer.from(await file.arrayBuffer())
  let format: "jpeg" | "png" | "webp"
  let width: number
  let height: number
  let sharp: typeof import("sharp").default
  try {
    // The hosted Node runtime loads Sharp through its native CommonJS entry.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    sharp = require("sharp")
  } catch (error) {
    console.error("Aura native image processing unavailable", error instanceof Error ? error.message : "Unable to load Sharp")
    const failure = new AdminError("Image processing is temporarily unavailable. Please try again.", 503)
    failure.cause = error
    throw failure
  }
  try {
    const image = sharp(bytes, { limitInputPixels: 25_000_000, failOn: "error" })
    const metadata = await image.metadata()
    if (metadata.format !== "jpeg" && metadata.format !== "png" && metadata.format !== "webp") {
      throw new AdminError("Choose a JPEG, PNG or WebP image.")
    }
    format = metadata.format
    width = metadata.width ?? 0
    height = metadata.height ?? 0
    if (!width || !height || width > 5000 || height > 5000 || (metadata.pages ?? 1) > 1) {
      throw new AdminError("Choose a single image no larger than 5000 × 5000 pixels.")
    }
    if (kind === "hero" && (format === "jpeg" || !metadata.hasAlpha)) {
      throw new AdminError("This image has no transparency. Choose a transparent PNG or WebP.")
    }
    const stats = await image.stats()
    if (kind === "hero") {
      const alpha = stats.channels[stats.channels.length - 1]
      if (stats.isOpaque) {
        throw new AdminError("This image has no transparency. Choose a transparent PNG or WebP.")
      }
      if (alpha.max === 0) throw new AdminError("This image is completely transparent. Choose a visible product image.")
      if (alpha.min !== 0) throw new AdminError("Choose a PNG or WebP with a fully transparent background.")
    }
  } catch (error) {
    if (error instanceof AdminError) throw error
    throw new AdminError("The image could not be read. Choose a valid image file.")
  }

  const key = `${randomUUID()}.${format === "jpeg" ? "jpg" : format}`
  const asset: MediaAsset = {
    key, path: mediaPrefix + key, name: file.name.slice(0, 180) || key,
    kind, width, height, mime: `image/${format}`, createdAt: new Date().toISOString(),
  }
  return { asset, bytes }
}

export async function uploadMedia(access: AdminAccess, file: File, kind: MediaKind) {
  const { asset, bytes } = await prepareImage(file, kind)
  if (!access.database) return putLocalMedia(asset, bytes)
  const bucket = access.database.storage.from(MEDIA_BUCKET)
  const { error: uploadError } = await bucket.upload(asset.key, bytes, {
    contentType: asset.mime, upsert: false, cacheControl: "3600",
  })
  if (uploadError) throw new AdminError("The image could not be uploaded.", 503)
  const { error } = await access.database.from("aura_catalog_media").insert({
    key: asset.key, name: asset.name, kind: asset.kind, mime: asset.mime,
    width: asset.width, height: asset.height,
  })
  if (error) {
    await bucket.remove([asset.key])
    throw new AdminError("The image could not be saved to the media library.", 503)
  }
  return asset
}
