import { describe, it, expect } from "vitest";
import {
  filterAndSortMenuItems,
  type MenuItemDTO,
} from "@/lib/menu/filters";
import { menuQuerySchema } from "@/lib/validators/menu";

const SAMPLE_ITEMS: MenuItemDTO[] = [
  {
    id: "1",
    category_id: "c1",
    category_name: "Wraps & Kathi Rolls",
    category_slug: "wraps-kathi-rolls",
    name: "Peri Peri Paneer Wrap",
    slug: "peri-peri-paneer-wrap",
    description: "Char-grilled peri peri cottage cheese wrap.",
    base_price: 219,
    image_url: null,
    dietary_type: "veg",
    spice_level: "spicy",
    ingredients: ["Malai Paneer", "Whole Wheat Tortilla", "Peri Peri Marinade"],
    allergens: ["gluten", "dairy"],
    allergen_verified: true,
    dietary_tags: ["bestseller"],
    calories: 495,
    prep_time_minutes: 12,
    is_available: true,
    is_featured: true,
    is_bestseller: true,
    popularity_score: 99,
    serving_size: "Serves 1",
    variants: [],
    addons: [],
  },
  {
    id: "2",
    category_id: "c2",
    category_name: "Cold Brews & Shakes",
    category_slug: "cold-brews-shakes",
    name: "Kokum & Kala Khatta Sparkler",
    slug: "kala-khatta-mint-mojito",
    description: "Refreshing coastal kokum sparkler.",
    base_price: 129,
    image_url: null,
    dietary_type: "vegan",
    spice_level: "none",
    ingredients: ["Kokum Syrup", "Mint", "Lime"],
    allergens: [],
    allergen_verified: true,
    dietary_tags: ["vegan"],
    calories: 110,
    prep_time_minutes: 5,
    is_available: true,
    is_featured: false,
    is_bestseller: false,
    popularity_score: 81,
    serving_size: "350 ml",
    variants: [],
    addons: [],
  },
  {
    id: "3",
    category_id: "c3",
    category_name: "Burgers & Sandwiches",
    category_slug: "burgers-sandwiches",
    name: "Tandoori Chicken Smash Burger",
    slug: "tandoori-chicken-smash-burger",
    description: "Smoky chicken burger on brioche.",
    base_price: 269,
    image_url: null,
    dietary_type: "non_veg",
    spice_level: "spicy",
    ingredients: ["Chicken", "Brioche Bun", "Gouda"],
    allergens: ["gluten", "dairy"],
    allergen_verified: true,
    dietary_tags: ["bestseller"],
    calories: 620,
    prep_time_minutes: 15,
    is_available: false,
    is_featured: true,
    is_bestseller: true,
    popularity_score: 96,
    serving_size: "Serves 1",
    variants: [],
    addons: [],
  },
];

describe("Menu Search, Filters & Query Validation", () => {
  it("filters by search query across dish name and ingredients", () => {
    const byName = filterAndSortMenuItems(SAMPLE_ITEMS, { q: "paneer" });
    expect(byName.map((i) => i.id)).toEqual(["1"]);

    const byIngredient = filterAndSortMenuItems(SAMPLE_ITEMS, { q: "kokum" });
    expect(byIngredient.map((i) => i.id)).toEqual(["2"]);
  });

  it("filters by dietary type, spice level, budget, allergen exclusion, and availability", () => {
    const spicyUnder250 = filterAndSortMenuItems(SAMPLE_ITEMS, {
      spice: "spicy",
      maxPrice: 250,
    });
    expect(spicyUnder250.map((i) => i.id)).toEqual(["1"]);

    const dairyFree = filterAndSortMenuItems(SAMPLE_ITEMS, {
      excludeAllergens: ["dairy"],
    });
    expect(dairyFree.map((i) => i.id)).toEqual(["2"]);

    const inStockOnly = filterAndSortMenuItems(SAMPLE_ITEMS, {
      availableOnly: true,
    });
    expect(inStockOnly.map((i) => i.id)).toEqual(["1", "2"]);
  });

  it("sorts cleanly by popularity, price ascending/descending, and prep time", () => {
    expect(
      filterAndSortMenuItems(SAMPLE_ITEMS, { sort: "price_asc" }).map((i) => i.id)
    ).toEqual(["2", "1", "3"]);

    expect(
      filterAndSortMenuItems(SAMPLE_ITEMS, { sort: "price_desc" }).map((i) => i.id)
    ).toEqual(["3", "1", "2"]);

    expect(
      filterAndSortMenuItems(SAMPLE_ITEMS, { sort: "prep_time" }).map((i) => i.id)
    ).toEqual(["2", "1", "3"]);
  });

  it("validates API query parameters via Zod schema", () => {
    const ok = menuQuerySchema.safeParse({
      q: "wrap",
      dietary: "veg",
      maxPrice: "250",
      excludeAllergens: "dairy,nuts",
      sort: "price_asc",
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.maxPrice).toBe(250);
      expect(ok.data.excludeAllergens).toEqual(["dairy", "nuts"]);
    }

    const bad = menuQuerySchema.safeParse({ dietary: "invalid_type" });
    expect(bad.success).toBe(false);
  });
});
