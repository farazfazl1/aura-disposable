import type { StoreProduct, StoreProductType } from "@/lib/storeCatalog"

export function typeTheme(type: StoreProductType) {
  if (type === "indica") {
    return {
      heroStart: "#eee8f7",
      heroMiddle: "#b8a4cf",
      heroEnd: "#5c4377",
      heroDeep: "#573b75",
      accent: "#e2b93b",
      soft: "#f5effb",
      text: "text-[#5c347f]",
      border: "border-[#bca8d4]",
      softBg: "bg-[#f4ecff]",
      button: "bg-[#54336f] hover:bg-[#422657]",
    }
  }

  if (type === "hybrid" || type === "sample") {
    return {
      heroStart: "#e9f3ed",
      heroMiddle: "#a8cdbb",
      heroEnd: "#326f5a",
      heroDeep: "#175b48",
      accent: "#e2b93b",
      soft: "#eef8f2",
      text: "text-[#17654e]",
      border: "border-[#9ac8b4]",
      softBg: "bg-[#e7f5ee]",
      button: "bg-[#17654e] hover:bg-[#104c3b]",
    }
  }

  return {
    heroStart: "#fff8dc",
    heroMiddle: "#efd783",
    heroEnd: "#98752b",
    heroDeep: "#725316",
    accent: "#5a4010",
    soft: "#fff7dc",
    text: "text-[#805b0b]",
    border: "border-[#dfc56b]",
    softBg: "bg-[#fff7dc]",
    button: "bg-[#725316] hover:bg-[#573e0e]",
  }
}

export const PRODUCT_HERO_THEMES: Record<
  string,
  {
    image: string
    heroStart: string
    heroMiddle: string
    heroEnd: string
    heroDeep: string
    accent: string
  }
> = {
  "sweet-island": {
    image: "/images/cutouts/sweet-island.png",
    heroStart: "#fff9cf",
    heroMiddle: "#f1d86d",
    heroEnd: "#2b5b3b",
    heroDeep: "#183d2a",
    accent: "#ffe27a",
  },
  "blue-dream": {
    image: "/images/cutouts/blue-dream-full.png",
    heroStart: "#f2f6ff",
    heroMiddle: "#b7cbea",
    heroEnd: "#5479aa",
    heroDeep: "#254b78",
    accent: "#e4bc3e",
  },
  og: {
    image: "/images/cutouts/og.png",
    heroStart: "#ece9e2",
    heroMiddle: "#9f9a91",
    heroEnd: "#363432",
    heroDeep: "#1b1a19",
    accent: "#e0b84a",
  },
  "og-mint": {
    image: "/images/cutouts/og-mint.png",
    heroStart: "#edf5ef",
    heroMiddle: "#a8c7b0",
    heroEnd: "#356149",
    heroDeep: "#183f2c",
    accent: "#e0bd4a",
  },
  "persian-gold": {
    image: "/images/cutouts/persian-gold.png",
    heroStart: "#fff1d7",
    heroMiddle: "#f0aa52",
    heroEnd: "#a84f0c",
    heroDeep: "#753306",
    accent: "#ffe19b",
  },
  blueberry: {
    image: "/images/cutouts/blueberry.png",
    heroStart: "#eef2ff",
    heroMiddle: "#aab9e2",
    heroEnd: "#405c91",
    heroDeep: "#243c70",
    accent: "#e4bc3e",
  },
  jealousy: {
    image: "/images/cutouts/jealousy.png",
    heroStart: "#fae9e7",
    heroMiddle: "#d9918c",
    heroEnd: "#922232",
    heroDeep: "#68101e",
    accent: "#edc752",
  },
  "laughing-buddha": {
    image: "/images/cutouts/laughing-buddha.png",
    heroStart: "#fff4c8",
    heroMiddle: "#ddb94c",
    heroEnd: "#755311",
    heroDeep: "#372705",
    accent: "#fff0a8",
  },
}


export function productTheme(product: Pick<StoreProduct, "slug" | "type">) {
  return { ...typeTheme(product.type), ...PRODUCT_HERO_THEMES[product.slug] }
}
