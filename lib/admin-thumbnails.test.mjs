import assert from "node:assert/strict"
import test from "node:test"
import { statSync } from "node:fs"
import { fileURLToPath } from "node:url"
import sharp from "sharp"
import { adminThumbnail } from "./admin-thumbnails.ts"
import { STORE_PRODUCTS, productHeroImage, productListingImage } from "./storeCatalog.ts"

test("admin thumbnails are smaller and retain the transparency of built-in product images", async () => {
  const paths = new Set(STORE_PRODUCTS.filter((product) => product.type !== "sample")
    .flatMap((product) => [productListingImage(product), productHeroImage(product), ...(product.colors ?? []).map((color) => color.image)]))
  for (const original of paths) {
    const thumbnail = adminThumbnail(original)
    assert.notEqual(thumbnail, original)
    const sourceFile = new URL(`../public${original}`, import.meta.url)
    const thumbnailFile = new URL(`../public${thumbnail}`, import.meta.url)
    assert(statSync(thumbnailFile).size < statSync(sourceFile).size)
    const metadata = await sharp(fileURLToPath(thumbnailFile)).metadata()
    assert(metadata.width <= 480 && metadata.height <= 480)
    if (original.startsWith("/images/cutouts/")) assert(metadata.hasAlpha)
  }
  const uploaded = "/api/catalog/media/11111111-1111-4111-8111-111111111111.png"
  assert.equal(adminThumbnail(uploaded), uploaded)
})
