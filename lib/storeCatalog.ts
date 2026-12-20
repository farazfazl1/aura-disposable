export type VapeType = "indica" | "sativa" | "hybrid";
export type StoreProductType = VapeType | "sample";

export const PAYMENT_SAMPLE_UNIT_PRICE = 1;

export type StoreProductColor = {
  id: string;
  name: string;
  image: string;
  swatch: string;
  enabledFormats?: string[];
};

export type StoreFormat = { value: string; enabled: boolean };

export type StoreProduct = {
  slug: string;
  name: string;
  type: StoreProductType;
  status?: "active" | "inactive";
  grade: string;
  image: string;
  gallery: string[];
  flavor: string;
  effects: string;
  size: string;
  price: string;
  description: string;
  overview: string;
  experience: string;
  finish: string;
  notes: string[];
  specs: { label: string; value: string }[];
  colors?: StoreProductColor[];
  listingImage?: string;
  heroImage?: string;
  formats?: StoreFormat[];
  priceCents?: number;
  discountPercent?: number | null;
};

export const STORE_FORMATS = ["1ml", "2ml"] as const;

export function isStoreFormatAvailable(slug: string, format: string): boolean {
  const product = STORE_PRODUCTS.find((entry) => entry.slug === slug.toLowerCase());
  return product ? isProductFormatAvailable(product, format) : false;
}

export const STORE_PRODUCTS: StoreProduct[] = [
  {
    slug: "sample",
    name: "Sample",
    type: "sample",
    grade: "Payment test",
    image: "",
    gallery: [],
    flavor: "Live card payment verification",
    effects: "",
    size: "Sample",
    price: `$${PAYMENT_SAMPLE_UNIT_PRICE.toFixed(2)}`,
    description: "Use this sample to verify a live payment through the Aura checkout. For payment testing only.",
    overview: "",
    experience: "",
    finish: "",
    notes: [],
    specs: [],
  },
  {
    slug: "sweet-island",
    name: "Sweet Island",
    type: "sativa",
    grade: "Premium Grade",
    image: "/images/12.jpg",
    gallery: ["/images/12.jpg", "/images/4.jpg"],
    flavor: "Coconut • Guava • Mango • Pineapple",
    effects: "Creative Energy • Uplifted • Happy • Focused",
    size: "1ml • 2ml",
    price: "$40",
    description:
      "Elevate your session with Sweet Island - a vibrant sativa profile infused with lush tropical sweetness and classic skunk depth. Bright fruit layers meet crisp herbal undertones, delivering a clean cerebral lift and an effortlessly happy vibe. Designed for daytime momentum, creativity, and social flow.",
    overview:
      "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ultrices gravida dictum fusce ut placerat orci nulla.",
    experience:
      "Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium.",
    finish:
      "Ut enim ad minima veniam, quis nostrum exercitationem ullam corporis suscipit laboriosam.",
    notes: ["Lorem Pine", "Ipsum Resin", "Dolor Spice", "Sit Citrus"],
    specs: [{ label: "Terpenes", value: "Limonene • Pinene • Myrcene" }],
  },
  {
    slug: "blue-dream",
    name: "Blue Dream",
    type: "sativa",
    grade: "Premium Grade",
    image: "/images/8.jpg",
    gallery: ["/images/8.jpg", "/images/5.jpg"],
    flavor: "Sweet Blueberry",
    effects: "Creative, Energy, Focus, Uplift",
    size: "1ml • 2ml",
    price: "$40",
    description:
      "Blue Dream is a vibrant berry-forward strain profile inspired by the classic fusion of Blueberry and Haze. Juicy blueberry sweetness opens the experience, layered with subtle citrus brightness and fresh pine undertones. Smooth on the inhale and clean on the finish — designed for daytime creativity, mental clarity, and an elevated social rhythm.",
    overview:
      "Quis ipsum suspendisse ultrices gravida dictum fusce ut placerat orci nulla. Nibh venenatis cras sed felis eget.",
    experience:
      "Nemo enim ipsam voluptatem quia voluptas sit aspernatur aut odit aut fugit.",
    finish:
      "Neque porro quisquam est, qui dolorem ipsum quia dolor sit amet, consectetur.",
    notes: ["Lorem Citrus", "Ipsum Bloom", "Dolor Sweet", "Sit Bright"],
    specs: [{ label: "Terpenes", value: "Limonene • Pinene • Myrcene • Ocimene" }],
  },
  {
    slug: "og",
    name: "OG",
    type: "indica",
    grade: "Premium Grade",
    image: "/images/IMG_20260408_135851_018.jpg",
    gallery: ["/images/IMG_20260408_135851_018.jpg"],
    flavor: "Berry, Bubble Gum, Earthy",
    effects: "Calm, Rest, Deep Relaxation",
    size: "1ml • 2ml",
    price: "$40",
    description:
      "OG is a rich, dessert-inspired indica profile blending sweet berry notes with nostalgic bubble gum and smooth earthy depth. Creamy on the inhale and grounding on the finish, this strain is crafted for evening wind-down, body ease, and tranquil rest.",
    overview:
      "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.",
    experience:
      "Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim.",
    finish:
      "Curabitur non nulla sit amet nisl tempus convallis quis ac lectus.",
    notes: ["Lorem Floral", "Ipsum Smoke", "Dolor Calm", "Sit Velvet"],
    specs: [
      { label: "Battery", value: "Premium Core" },
      { label: "Device", value: "Disposable" },
      { label: "Series", value: "Aura Signature" },
    ],
  },
  {
    slug: "og-mint",
    name: "OG Mint",
    type: "indica",
    grade: "Premium Grade",
    image: "/images/10.jpg",
    gallery: ["/images/10.jpg", "/images/6.jpg"],
    flavor: "Cool Mint • Earthy OG • Pine •",
    effects: "Deep Relaxation • Body Calm • Restful",
    size: "1ml • 2ml",
    price: "$40",
    description:
      "OG Mint is a cool, earthy indica profile layered with crisp mint and classic OG depth. Smooth on the inhale with a refreshing herbal finish, this strain settles into a soothing full-body calm. Crafted for evening wind-down, quiet moments, and deep restorative rest.",
    overview:
      "Mauris blandit aliquet elit, eget tincidunt nibh pulvinar a. Donec rutrum congue leo eget malesuada.",
    experience:
      "Praesent sapien massa, convallis a pellentesque nec, egestas non nisi.",
    finish: "Curabitur aliquet quam id dui posuere blandit.",
    notes: ["Lorem Mint", "Ipsum Cool", "Dolor Shadow", "Sit Crisp"],
    specs: [
      { label: "Battery", value: "Premium Core" },
      { label: "Device", value: "Disposable" },
      { label: "Series", value: "Aura Signature" },
    ],
  },
  {
    slug: "persian-gold",
    name: "Persian Gold",
    type: "sativa",
    grade: "Premium Grade",
    image: "/images/9.jpg",
    gallery: ["/images/9.jpg", "/images/2 (1).jpg"],
    flavor: "Exotic Spice, Floral, Sweet Citrus",
    effects: "Uplifted • Creative Energy • Focus • Euphoric",
    size: "1ml • 2ml",
    price: "$40",
    description:
      "Persian Gold is a rare, spice-forward sativa profile inspired by the warmth and elegance of golden saffron threads. Delicate floral sweetness blends with subtle citrus brightness and a smooth herbal finish. Light on the body yet vibrant in the mind - crafted for daytime clarity, elevated mood, and creative momentum.",
    overview:
      "Vivamus suscipit tortor eget felis porttitor volutpat. Pellentesque in ipsum id orci porta dapibus.",
    experience:
      "Donec sollicitudin molestie malesuada. Proin eget tortor risus.",
    finish:
      "Vestibulum ac diam sit amet quam vehicula elementum sed sit amet dui.",
    notes: ["Lorem Berry", "Ipsum Spark", "Dolor Lift", "Sit Energy"],
    specs: [
      { label: "Battery", value: "Premium Core" },
      { label: "Device", value: "Disposable" },
      { label: "Series", value: "Aura Signature" },
    ],
  },
  {
    slug: "blueberry",
    name: "Blueberry",
    type: "sativa",
    grade: "Premium Grade",
    image: "/images/13.jpg",
    gallery: ["/images/13.jpg", "/images/1.jpg"],
    flavor: "Sweet Blueberry, Light Citrus",
    effects: "Uplifted • Creative Energy • Focus • Happy",
    size: "1ml • 2ml",
    price: "$40",
    description:
      "Blueberry is a vibrant fruit-forward sativa bursting with juicy berry sweetness and a subtle citrus lift. Smooth and clean on the inhale, it delivers a bright cerebral buzz with steady focus and feel-good energy - perfect for daytime creativity and social flow.",
    overview:
      "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ultrices gravida dictum fusce ut placerat orci nulla.",
    experience:
      "Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium.",
    finish:
      "Ut enim ad minima veniam, quis nostrum exercitationem ullam corporis suscipit laboriosam.",
    notes: ["Lorem Pine", "Ipsum Resin", "Dolor Spice", "Sit Citrus"],
    specs: [{ label: "Terpenes", value: "Limonene • Pinene • Myrcene" }],
  },
  {
    slug: "jealousy",
    name: "Jealousy",
    type: "hybrid",
    grade: "Premium Grade",
    image: "/images/11.jpg",
    gallery: ["/images/11.jpg", "/images/3.jpg"],
    flavor: "Earthy • Fruity • Kush",
    effects: "Creative Boost • Euphoria • Talkative • Social Energy",
    size: "1ml • 2ml",
    price: "$40",
    description:
      "Elevate your experience with Jealousy - a refined hybrid that blends earthy richness with vibrant fruit undertones. Designed for smooth mental uplift and relaxed body ease, this strain delivers social warmth, giggly euphoria, and effortless clarity.",
    overview:
      "A balanced hybrid profile built for a calm body feel with a bright, social headspace.",
    experience:
      "Smooth uplift with a comfortable, grounded finish that stays clear and functional.",
    finish: "Clean kush notes with a subtle fruity sweetness.",
    notes: ["Earthy Kush", "Bright Fruit", "Smooth Uplift", "Social Ease"],
    specs: [
      { label: "Battery", value: "Premium Core" },
      { label: "Device", value: "Disposable" },
      { label: "Series", value: "Aura Signature" },
    ],
  },
  {
    slug: "laughing-buddha",
    name: "Laughing Buddha",
    type: "sativa",
    grade: "Premium Grade",
    image: "/images/7.jpg",
    gallery: ["/images/7.jpg"],
    flavor: "Earthy • Gas • Pine",
    effects: "Energetic • Uplifted • Euphoric • Focused",
    size: "1ml • 2ml",
    price: "$40",
    description:
      "Step into a brighter state with Laughing Buddha - a vibrant sativa expression infused with earthy depth, light gassy character, and fresh pine clarity. Its balanced profile creates an energetic and uplifting headspace designed for daytime movement, positive mood, and sharp creative flow.",
    overview:
      "A vibrant sativa expression infused with earthy depth, light gassy character, and fresh pine clarity.",
    experience:
      "An energetic and uplifting headspace designed for daytime movement.",
    finish: "Fresh pine clarity with a light gassy character.",
    notes: ["Earthy", "Gas", "Pine"],
    specs: [
      { label: "Battery", value: "Premium Core" },
      { label: "Device", value: "Disposable" },
      { label: "Series", value: "Aura Signature" },
    ],
    colors: [
      {
        id: "black",
        name: "Black",
        image: "/images/cutouts/laughing-buddha.png",
        swatch: "#1b1a19",
      },
      {
        id: "ivory",
        name: "Ivory",
        image: "/images/cutouts/laughing-buddha-ivory.png",
        swatch: "#e7e5da",
      },
    ],
  },
];

export function getDefaultStoreProductColor(slug: string): StoreProductColor | undefined {
  return getStoreProductColors(slug)[0];
}

export function isPaymentSample(slug: string): boolean {
  return slug.toLowerCase() === "sample";
}

export function normalizeFormat(format: string) {
  return format.replace(/\s+/g, "").toLowerCase();
}

export function productFormats(product: StoreProduct): StoreFormat[] {
  if (product.type === "sample") return [{ value: "sample", enabled: true }];
  return product.formats ?? STORE_FORMATS.map((value) => ({
    value,
    enabled: product.slug === "og" ? value === "1ml" : value === "2ml",
  }));
}

export function isProductVariantAvailable(product: StoreProduct, format: string, colorId?: string) {
  if (product.status === "inactive") return false;
  const value = normalizeFormat(format);
  if (!productFormats(product).some((entry) => entry.value === value && entry.enabled)) return false;
  if (!product.colors?.length) return !colorId;
  const color = product.colors.find((entry) => entry.id === colorId);
  return Boolean(color && (!color.enabledFormats || color.enabledFormats.includes(value)));
}

export function isProductFormatAvailable(product: StoreProduct, format: string) {
  if (!product.colors?.length) return isProductVariantAvailable(product, format);
  return product.colors.some((color) => isProductVariantAvailable(product, format, color.id));
}

export function resolveVariant(product: StoreProduct, format: string, colorId?: string, colorName?: string) {
  const value = normalizeFormat(format)
  const color = colorId
    ? product.colors?.find((option) => option.id === colorId)
    : colorName ? product.colors?.find((option) => option.name.toLowerCase() === colorName.toLowerCase()) : undefined
  if ((colorId || colorName) && !color) return null
  if (!isProductVariantAvailable(product, value, color?.id)) return null
  return { format: value, color }
}

export function firstAvailableVariant(product: StoreProduct) {
  for (const { value } of productFormats(product)) {
    if (!product.colors?.length && isProductVariantAvailable(product, value)) return { format: value, color: undefined };
    const color = product.colors?.find((option) => isProductVariantAvailable(product, value, option.id));
    if (color) return { format: value, color };
  }
  return null;
}

export function productListingImage(product: StoreProduct) {
  return product.listingImage ?? `/images/listing/${product.slug}.webp`;
}

export function productHeroImage(product: StoreProduct) {
  return product.heroImage ?? product.colors?.[0]?.image ??
    `/images/cutouts/${product.slug === "blue-dream" ? "blue-dream-full" : product.slug}.png`;
}

export function productPriceCents(product: StoreProduct) {
  return product.priceCents ?? Math.round(Number(product.price.replace(/[^0-9.]/g, "")) * 100);
}

export function getStoreProductColors(slug: string): StoreProductColor[] {
  return STORE_PRODUCTS.find((product) => product.slug.toLowerCase() === slug.toLowerCase())?.colors ?? [];
}

const FEATURED_SLUG_ORDER = [
  "sweet-island",
  "blue-dream",
  "og",
  "og-mint",
  "persian-gold",
  "blueberry",
  "jealousy",
  "laughing-buddha",
] as const;

export function getFeaturedStoreProducts(): StoreProduct[] {
  const bySlug = new Map(STORE_PRODUCTS.map((p) => [p.slug, p]));
  return FEATURED_SLUG_ORDER.map((slug) => bySlug.get(slug)).filter(
    (p): p is StoreProduct => Boolean(p),
  );
}

export type StoreProductRecommendation = {
  product: StoreProduct & { type: VapeType };
  reason: string;
};

function normalizedTags(value: string): string[] {
  return splitToTags(value).map((tag) => tag.toLowerCase());
}

function sharedTags(left: string, right: string): string[] {
  const rightTags = new Set(normalizedTags(right));
  return normalizedTags(left).filter((tag) => rightTags.has(tag));
}

export function getCheckoutRecommendations(
  cartSlugs: string[],
  limit = 2,
  catalog: readonly StoreProduct[] = STORE_PRODUCTS,
): StoreProductRecommendation[] {
  const selectedSlugs = new Set(cartSlugs);
  const selectedProducts = catalog.filter((product) => product.type !== "sample" && selectedSlugs.has(product.slug));

  return catalog.filter(
    (product): product is StoreProduct & { type: VapeType } =>
      product.type !== "sample" && !selectedSlugs.has(product.slug) && firstAvailableVariant(product) !== null,
  )
    .map((product, catalogIndex) => {
      let bestScore = 0;
      let reason = "Popular Aura pick";

      for (const selectedProduct of selectedProducts) {
        const matchingFlavors = sharedTags(product.flavor, selectedProduct.flavor);
        const matchingEffects = sharedTags(product.effects, selectedProduct.effects);
        const sameType = product.type === selectedProduct.type;
        const score =
          (sameType ? 12 : 0) + matchingFlavors.length * 4 + matchingEffects.length * 2;

        if (score <= bestScore) continue;

        bestScore = score;
        if (matchingFlavors.length > 0) {
          reason = `Shares ${matchingFlavors[0]} flavor notes`;
        } else if (sameType) {
          reason = `Similar ${product.type} profile`;
        } else if (matchingEffects.length > 0) {
          reason = `Shares a ${matchingEffects[0]} effect`;
        }
      }

      return { product, reason, score: bestScore, catalogIndex };
    })
    .sort((left, right) => right.score - left.score || left.catalogIndex - right.catalogIndex)
    .slice(0, Math.max(0, limit))
    .map(({ product, reason }) => ({ product, reason }));
}

export function storeProductsByType(type: VapeType): StoreProduct[] {
  return STORE_PRODUCTS.filter((p) => p.type === type);
}

export function splitToTags(s: string): string[] {
  return s
    .split(/[•,]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function terpenesFromSpecs(specs: StoreProduct["specs"]): string[] {
  const row = specs.find((x) => x.label.toLowerCase() === "terpenes");
  if (row) return splitToTags(row.value);
  return ["Curated terpene blend"];
}

const SHOWCASE_COLORS: Record<
  string,
  { color: string; hoverColor: string; textColor: string }
> = {
  "sweet-island-skunk": {
    color: "#d9f0e8",
    hoverColor: "#c6e7dc",
    textColor: "text-gray-900",
  },
  "blurr-dream": {
    color: "#e0e8fb",
    hoverColor: "#d0dcf6",
    textColor: "text-gray-900",
  },
  "double-bubble-og": {
    color: "#eadcf6",
    hoverColor: "#dfcef0",
    textColor: "text-gray-900",
  },
  "og-mint": {
    color: "#dce9e1",
    hoverColor: "#cfe1d7",
    textColor: "text-gray-900",
  },
  saffron: {
    color: "#fff0b8",
    hoverColor: "#ffe79a",
    textColor: "text-gray-900",
  },
  blueberry: {
    color: "#dce5fb",
    hoverColor: "#ccd9f6",
    textColor: "text-gray-900",
  },
  "laughing-buddha": {
    color: "#ffefb3",
    hoverColor: "#ffe68e",
    textColor: "text-gray-900",
  },
  jealousy: {
    color: "#d8eee5",
    hoverColor: "#c5e3d6",
    textColor: "text-gray-900",
  },
};

export type ShowcaseProduct = {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  effects: string[];
  flavors: string[];
  terpenes: string[];
  color: string;
  textColor: string;
  hoverColor: string;
  sizes: string[];
};

export function storeProductToShowcase(p: StoreProduct): ShowcaseProduct {
  const palette = SHOWCASE_COLORS[p.slug] ?? {
    color: "#ffffff",
    hoverColor: "#f3f5f0",
    textColor: "text-gray-900",
  };
  return {
    slug: p.slug,
    name: p.name,
    tagline: p.grade,
    description: p.description,
    effects: splitToTags(p.effects),
    flavors: splitToTags(p.flavor),
    terpenes: terpenesFromSpecs(p.specs),
    color: palette.color,
    textColor: palette.textColor,
    hoverColor: palette.hoverColor,
    sizes: productFormats(p).filter((entry) => isProductFormatAvailable(p, entry.value)).map((entry) => entry.value),
  };
}

export function showcaseProductsForType(type: VapeType): ShowcaseProduct[] {
  return storeProductsByType(type).map(storeProductToShowcase);
}
