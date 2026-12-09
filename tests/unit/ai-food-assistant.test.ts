import { describe, it, expect, beforeEach } from "vitest";
import { detectCustomerLanguage } from "@/lib/ai/language";
import {
  extractQueryConstraints,
  runDeterministicFoodFallback,
  validateAndHydrateOrderDraft,
  validateAndHydrateRecommendations,
} from "@/lib/ai/food-assistant";
import {
  checkSlidingWindowRateLimit,
  resetRateLimiterForTests,
} from "@/lib/ai/rate-limit";
import { DEMO_MENU_ITEMS } from "../../supabase/seed/demo-catalog";
import type { MenuItemDTO } from "@/lib/menu/filters";

const LIVE_CATALOG: MenuItemDTO[] = DEMO_MENU_ITEMS.map((item, idx) => ({
  id: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`,
  category_id: `cat-${item.category_slug}`,
  category_name: item.category_slug,
  category_slug: item.category_slug,
  name: item.name,
  slug: item.slug,
  description: item.description,
  base_price: item.base_price,
  image_url: item.image_url,
  dietary_type: item.dietary_type,
  spice_level: item.spice_level,
  ingredients: item.ingredients,
  allergens: item.allergens,
  allergen_verified: true,
  dietary_tags: item.dietary_tags,
  calories: item.calories,
  prep_time_minutes: item.prep_time_minutes,
  is_available: item.slug !== "truffle-mushroom-cheese-melt", // 1 item unavailable for test
  is_featured: item.is_featured,
  is_bestseller: item.is_bestseller,
  popularity_score: item.popularity_score,
  serving_size: item.serving_size,
  variants: [],
  addons: [],
}));

describe("Multilingual Language Detection (EN / HI / Hinglish / PA)", () => {
  it("detects all four Master Brief example conversations accurately", () => {
    expect(detectCustomerLanguage("Suggest something spicy under ₹250.")).toBe("en");
    expect(
      detectCustomerLanguage("मुझे ₹200 के अंदर कुछ अच्छा खाने के लिए बताओ।")
    ).toBe("hi");
    expect(
      detectCustomerLanguage("Bhai kuch spicy suggest karo under 200.")
    ).toBe("hinglish");
    expect(
      detectCustomerLanguage("ਮੈਨੂੰ ਕੁਝ ਵਧੀਆ ਤੇ ਮਸਾਲੇਦਾਰ ਖਾਣਾ ਦੱਸੋ।")
    ).toBe("pa");
  });

  it("supports Romanized Punjabi detection and manual language overrides", () => {
    expect(detectCustomerLanguage("Veere kuch vadhiya te masaledar daso")).toBe("pa");
    expect(detectCustomerLanguage("Suggest spicy veg wraps", "hi")).toBe("hi");
    expect(detectCustomerLanguage("Bhai kuch batao", "pa")).toBe("pa");
  });
});

describe("AI Grounding, Post-Validation Anti-Hallucination & Fallback Engine", () => {
  it("extracts budget, dietary, spice, and allergen constraints across languages", () => {
    const c1 = extractQueryConstraints("Bhai kuch spicy veg suggest karo under 200");
    expect(c1.maxPrice).toBe(200);
    expect(c1.dietary).toBe("veg");
    expect(c1.spicyRequested).toBe(true);

    const c2 = extractQueryConstraints("मुझे ₹250 के अंदर dairy-free खाना बताओ");
    expect(c2.maxPrice).toBe(250);
    expect(c2.excludedAllergens).toContain("dairy");
    expect(c2.allergenMentioned).toBe(true);
  });

  it("strips hallucinated, unavailable, and allergen-violating item IDs in post-validation", () => {
    const availableById = new Map(LIVE_CATALOG.map((i) => [i.id, i]));
    const wrap = LIVE_CATALOG.find((i) => i.slug === "peri-peri-paneer-wrap")!;
    const unavailable = LIVE_CATALOG.find(
      (i) => i.slug === "truffle-mushroom-cheese-melt"
    )!;
    const veganCorn = LIVE_CATALOG.find((i) => i.slug === "crispy-corn-kurkure")!;

    const result = validateAndHydrateRecommendations(
      [
        { item_id: "hallucinated-id-999", reason: "Fake dish" },
        { item_id: unavailable.id, reason: "Sold out dish" },
        { item_id: wrap.id, reason: "Contains dairy" },
        { item_id: veganCorn.id, reason: "Dairy-free crisp corn" },
      ],
      [],
      availableById,
      ["dairy"]
    );

    expect(result.recommended_items).toHaveLength(1);
    expect(result.recommended_items[0].item_id).toBe(veganCorn.id);
    expect(result.recommended_items[0].base_price).toBe(veganCorn.base_price);
  });

  it("produces verified multilingual recommendations & allergen disclaimers in fallback mode", () => {
    const enSpicy = runDeterministicFoodFallback({
      message: "Suggest something spicy under ₹250.",
      languageMode: "auto",
      availableItems: LIVE_CATALOG,
    });
    expect(enSpicy.detected_language).toBe("en");
    expect(enSpicy.used_fallback).toBe(true);
    expect(enSpicy.recommended_items.length).toBeGreaterThan(0);
    for (const rec of enSpicy.recommended_items) {
      expect(rec.base_price).toBeLessThanOrEqual(250);
    }

    const paRes = runDeterministicFoodFallback({
      message: "ਮੈਨੂੰ ਕੁਝ ਵਧੀਆ ਤੇ ਮਸਾਲੇਦਾਰ ਖਾਣਾ ਦੱਸੋ।",
      languageMode: "auto",
      availableItems: LIVE_CATALOG,
    });
    expect(paRes.detected_language).toBe("pa");
    expect(paRes.recommended_items.length).toBeGreaterThan(0);

    const allergyRes = runDeterministicFoodFallback({
      message: "I have a nut and dairy allergy, suggest a combo",
      languageMode: "auto",
      availableItems: LIVE_CATALOG,
    });
    expect(allergyRes.allergen_warning).toBeTruthy();
    for (const rec of allergyRes.recommended_items) {
      expect(rec.allergens).not.toContain("dairy");
      expect(rec.allergens).not.toContain("nuts");
    }
  });

  it("prepares verified order_draft for English, Hinglish, and Punjabi order requests without auto-placing", () => {
    const coffeeOrder = runDeterministicFoodFallback({
      message: "Place a coffee order for me",
      languageMode: "auto",
      availableItems: LIVE_CATALOG,
    });
    expect(coffeeOrder.order_draft).not.toBeNull();
    expect(coffeeOrder.order_draft!.items).toHaveLength(1);
    expect(coffeeOrder.order_draft!.items[0].name.toLowerCase()).toContain("coffee");
    expect(coffeeOrder.order_draft!.items[0].quantity).toBe(1);
    expect(coffeeOrder.order_draft!.estimated_total).toBeGreaterThan(
      coffeeOrder.order_draft!.subtotal
    );

    const multiOrder = runDeterministicFoodFallback({
      message: "Order 2 Classic Cold Coffee and 1 Peri Peri Paneer Wrap for takeaway",
      languageMode: "auto",
      availableItems: LIVE_CATALOG,
    });
    expect(multiOrder.order_draft).not.toBeNull();
    expect(multiOrder.order_draft!.items).toHaveLength(2);
    expect(multiOrder.order_draft!.order_type_hint).toBe("takeaway");
    const coffeeLine = multiOrder.order_draft!.items.find((i) =>
      i.slug.includes("coffee")
    );
    const wrapLine = multiOrder.order_draft!.items.find(
      (i) => i.slug === "peri-peri-paneer-wrap"
    );
    expect(coffeeLine?.quantity).toBe(2);
    expect(wrapLine?.quantity).toBe(1);

    const hinglishOrder = runDeterministicFoodFallback({
      message: "Bhai ek cold coffee order kar do",
      languageMode: "auto",
      availableItems: LIVE_CATALOG,
    });
    expect(hinglishOrder.detected_language).toBe("hinglish");
    expect(hinglishOrder.order_draft?.items.length).toBeGreaterThan(0);

    const punjabiOrder = runDeterministicFoodFallback({
      message: "ਮੇਰੇ ਲਈ ਇੱਕ ਕੋਲਡ ਕੌਫੀ ਆਰਡਰ ਕਰੋ",
      languageMode: "auto",
      availableItems: LIVE_CATALOG,
    });
    expect(punjabiOrder.detected_language).toBe("pa");
    expect(punjabiOrder.order_draft?.items.length).toBeGreaterThan(0);
  });

  it("strips hallucinated, unavailable, and allergen-violating items from order_draft", () => {
    const availableById = new Map(LIVE_CATALOG.map((i) => [i.id, i]));
    const unavailable = LIVE_CATALOG.find(
      (i) => i.slug === "truffle-mushroom-cheese-melt"
    )!;
    const coffee = LIVE_CATALOG.find(
      (i) => i.slug === "classic-cafe-cold-coffee"
    )!;
    const veganSparkler = LIVE_CATALOG.find(
      (i) => i.slug === "kala-khatta-mint-mojito"
    )!;

    const draft = validateAndHydrateOrderDraft(
      {
        items: [
          { item_id: "fake-id-123", quantity: 3 },
          { item_id: unavailable.id, quantity: 1 },
          { item_id: coffee.id, quantity: 1 }, // has dairy
          { item_id: veganSparkler.id, quantity: 2 },
        ],
      },
      availableById,
      ["dairy"]
    );

    expect(draft).not.toBeNull();
    expect(draft!.items).toHaveLength(1);
    expect(draft!.items[0].item_id).toBe(veganSparkler.id);
    expect(draft!.items[0].quantity).toBe(2);
    expect(draft!.subtotal).toBe(veganSparkler.base_price * 2);
  });
});

describe("AI Sliding-Window Rate Limiter", () => {
  beforeEach(() => {
    resetRateLimiterForTests();
  });

  it("blocks requests exceeding the window quota and resets cleanly after expiry", () => {
    const t0 = 1_700_000_000_000;
    expect(checkSlidingWindowRateLimit("u1", 2, 60_000, t0).allowed).toBe(true);
    expect(checkSlidingWindowRateLimit("u1", 2, 60_000, t0 + 1000).allowed).toBe(true);

    const blocked = checkSlidingWindowRateLimit("u1", 2, 60_000, t0 + 2000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // After 61s window rolls over
    expect(checkSlidingWindowRateLimit("u1", 2, 60_000, t0 + 61_000).allowed).toBe(true);
  });
});
