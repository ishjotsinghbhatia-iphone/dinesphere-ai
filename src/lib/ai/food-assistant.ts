import { GoogleGenAI, Type } from "@google/genai";
import { getServerEnv } from "@/lib/env";
import {
  multiplyPaise,
  paiseToRupees,
  percentOfPaise,
  rupeesToPaise,
} from "@/lib/billing/money";
import {
  ALLERGEN_DISCLAIMER,
  STARTER_PROMPTS,
  detectCustomerLanguage,
  type LanguageMode,
} from "@/lib/ai/language";
import type { MenuItemDTO, PublicOfferDTO } from "@/lib/menu/filters";
import type {
  DietaryType,
  OrderType,
  SupportedLanguage,
} from "@/types/domain";
import type {
  FoodAssistantResponse,
  HydratedCombo,
  HydratedOrderDraft,
  HydratedOrderDraftItem,
  HydratedRecommendation,
} from "@/lib/ai/types";

export type {
  FoodAssistantResponse,
  HydratedCombo,
  HydratedOrderDraft,
  HydratedOrderDraftItem,
  HydratedRecommendation,
};

export interface CustomerAiContext {
  full_name?: string | null;
  dietary_preferences?: string[];
  allergens?: string[];
  spice_preference?: string | null;
  past_ordered_dish_names?: string[];
}

export interface ChatHistoryTurn {
  role: "user" | "assistant";
  content: string;
}

export interface ExtractedConstraints {
  maxPrice: number | null;
  dietary: DietaryType | null;
  spicyRequested: boolean;
  mildRequested: boolean;
  excludedAllergens: string[];
  allergenMentioned: boolean;
  wantsCombo: boolean;
  wantsPopular: boolean;
  wantsPrevious: boolean;
  wantsBeverage: boolean;
  wantsDessert: boolean;
  wantsToOrder: boolean;
  orderTypeHint: OrderType | null;
  partySize: "solo" | "couple" | "group" | null;
  keywords: string[];
}

/**
 * Extracts explicit dietary, budget, spice, allergen, and intent constraints
 * from English, Hindi, Hinglish, and Punjabi messages.
 */
export function extractQueryConstraints(
  text: string,
  profileAllergens: string[] = []
): ExtractedConstraints {
  const lower = text.toLowerCase();

  // Budget parsing: "under 250", "₹200", "200 ke andar", "200 se kam", "250 ਤੋਂ ਘੱਟ"
  let maxPrice: number | null = null;
  const pricePatterns = [
    /(?:under|below|within|less than|max|upto|up to|<=)\s*₹?\s*(\d{2,4})/i,
    /₹\s*(\d{2,4})\s*(?:के अंदर|से कम|तक|ਤੋਂ ਘੱਟ|ke andar|se kam|tak|under|below|max)/i,
    /(\d{2,4})\s*(?:के अंदर|से कम|ਤੋਂ ਘੱਟ|ke andar|se kam|rupees|rs|inr)/i,
    /₹\s*(\d{2,4})/i,
  ];
  for (const regex of pricePatterns) {
    const match = text.match(regex);
    if (match?.[1]) {
      const val = Number(match[1]);
      if (val >= 50 && val <= 5000) {
        maxPrice = val;
        break;
      }
    }
  }

  let dietary: DietaryType | null = null;
  if (/\b(vegan|plant[\s-]?based)\b/i.test(lower)) {
    dietary = "vegan";
  } else if (
    /\b(non[\s-]?veg|chicken|meat)\b/i.test(lower) ||
    /चिकन|ਨਾਨ[\s-]?ਵੈਜ|ਚਿਕਨ/.test(text)
  ) {
    dietary = "non_veg";
  } else if (
    /\b(veg|vegetarian|paneer|shakahari)\b/i.test(lower) ||
    /वेज|शाकाहारी|ਪਨੀਰ|ਵੇਜ/.test(text)
  ) {
    dietary = "veg";
  } else if (/\b(egg|anda|bhurji)\b/i.test(lower)) {
    dietary = "egg";
  }

  const spicyRequested =
    /\b(spicy|masaledar|teekha|tikha|hot|fiery|chatpata|peri peri|chilli)\b/i.test(
      lower
    ) || /तीखा|मसालेदार|चटपटा|ਮਸਾਲੇਦਾਰ|ਤਿੱਖਾ/.test(text);

  const mildRequested =
    /\b(mild|not spicy|less spicy|kam teekha|light|bland|no spice)\b/i.test(
      lower
    ) || /कम तीखा|हल्का|ਘੱਟ ਮਿਰਚ/.test(text);

  const excluded = new Set(profileAllergens.map((a) => a.toLowerCase()));
  let allergenMentioned = profileAllergens.length > 0;

  const allergenMentionedInText =
    /\b(allerg|allergy|allergic)\b/i.test(lower) || /एलर्जी|ਐਲਰਜੀ/.test(text);
  if (allergenMentionedInText) {
    allergenMentioned = true;
  }

  const allergenChecks: Array<[string, RegExp, RegExp]> = [
    [
      "dairy",
      /\b(dairy[\s-]?free|no dairy|lactose|milk allergy|dairy allergy|without milk|bina doodh)\b/i,
      /\b(dairy|milk|lactose|paneer|cheese)\b/i,
    ],
    [
      "nuts",
      /\b(nut[\s-]?free|no nuts|peanut|nut allergy|nuts allergy|almond allergy|cashew allergy)\b/i,
      /\b(nut|nuts|peanut|peanuts|almond|cashew|walnut|pistachio)\b/i,
    ],
    [
      "gluten",
      /\b(gluten[\s-]?free|no gluten|celiac|wheat allergy|gluten allergy)\b/i,
      /\b(gluten|wheat)\b/i,
    ],
    [
      "soy",
      /\b(soy[\s-]?free|no soy|soya allergy|soy allergy)\b/i,
      /\b(soy|soya)\b/i,
    ],
    [
      "egg",
      /\b(egg[\s-]?free|no egg|eggless|egg allergy)\b/i,
      /\b(egg|eggs)\b/i,
    ],
    [
      "sesame",
      /\b(sesame[\s-]?free|no sesame|sesame allergy)\b/i,
      /\b(sesame|til|tahini)\b/i,
    ],
  ];

  for (const [allergen, explicitPattern, contextPattern] of allergenChecks) {
    if (
      explicitPattern.test(lower) ||
      (allergenMentionedInText && contextPattern.test(lower))
    ) {
      excluded.add(allergen);
      allergenMentioned = true;
    }
  }

  const wantsCombo =
    /\b(combo|pair|pairs|with|together|meal|deal|saath|sath)\b/i.test(lower) ||
    /कॉम्बो|साथ|ਨਾਲ/.test(text);
  const wantsPopular =
    /\b(popular|best|bestseller|famous|signature|recommend|top|mashhoor|vadhiya|vadiya|accha|acha|badiya)\b/i.test(
      lower
    ) || /पॉपुलर|बढ़िया|अच्छा|ਮਸ਼ਹੂਰ|ਵਧੀਆ/.test(text);
  const wantsPrevious =
    /\b(previous|last order|again|before|history|pichla|usual)\b/i.test(lower);
  const wantsBeverage =
    /\b(coffee|chai|tea|drink|shake|lassi|cold brew|beverage|peene|peen|kaapi)\b/i.test(
      lower
    ) || /चाय|कॉफी|लस्सी|ਚਾਹ|ਕੌਫੀ|ਲੱਸੀ/.test(text);
  const wantsDessert =
    /\b(dessert|sweet|cake|brownie|cheesecake|meetha|mithai|tiramisu|mousse)\b/i.test(
      lower
    ) || /मीठा|मिठाई|ਮਿੱਠਾ/.test(text);

  const wantsToOrder =
    /\b(place\s+(?:an?|my|the)?\s*[\w\s]{0,28}order|order\s+(?:a|an|me|for|some|one|two|three|four|five|\d+|ek|do|teen|char|this|that|it|kar|karo|kardo|karna|lagao|de\s*do)|want\s+to\s+order|like\s+to\s+order|would\s+like\s+to\s+order|can\s+you\s+order|book\s+(?:a|an|me|\d+)|get\s+me\s+(?:a|an|some|one|two|three|\d+)|i['’]?ll\s+have|send\s+me\s+(?:a|an|\d+)|mangwa\s*do|order\s+kr\s*do|bhej\s*do|le\s+aao)\b/i.test(
      lower
    ) ||
    /(?:ऑर्डर|आर्डर|मंगवा|भेज दो|ले आओ|ਆਰਡਰ|ਮੰਗਵਾ|ਭੇਜ ਦਿਓ|ਲਿਆਓ)/.test(text);

  let orderTypeHint: OrderType | null = null;
  if (/\b(dine[\s-]?in|at\s+(?:my\s+)?table|on\s+table)\b/i.test(lower) || /टेबल|ਟੇਬਲ/.test(text)) {
    orderTypeHint = "dine_in";
  } else if (/\b(take[\s-]?away|pick[\s-]?up|parcel|pack\s+it)\b/i.test(lower) || /पैक|पार्सल/.test(text)) {
    orderTypeHint = "takeaway";
  } else if (/\b(deliver|delivery|to\s+my\s+home)\b/i.test(lower) || /डिलीवरी|घर/.test(text)) {
    orderTypeHint = "delivery";
  }

  let partySize: "solo" | "couple" | "group" | null = null;
  if (/\b(group|friends|party|family|4 people|5 people|6 people|dosto|sharing)\b/i.test(lower)) {
    partySize = "group";
  } else if (/\b(couple|date|2 people|two people|do logo|दो लोगों)\b/i.test(lower)) {
    partySize = "couple";
  } else if (/\b(solo|just me|one person|alone|akele)\b/i.test(lower)) {
    partySize = "solo";
  }

  const dishKeywords = [
    "paneer",
    "chicken",
    "wrap",
    "roll",
    "burger",
    "sandwich",
    "pasta",
    "flatbread",
    "pizza",
    "biryani",
    "bowl",
    "fries",
    "chaat",
    "chai",
    "coffee",
    "cold coffee",
    "cappuccino",
    "latte",
    "cold brew",
    "kaapi",
    "kahwa",
    "hot chocolate",
    "shake",
    "lassi",
    "mojito",
    "sparkler",
    "brownie",
    "cheesecake",
    "tiramisu",
    "rasmalai",
    "mousse",
    "mushroom",
    "chole",
    "rajma",
    "dal",
    "falafel",
    "soya",
    "pav bhaji",
    "corn",
    "sholay",
    "papdi",
  ].filter((kw) => lower.includes(kw));

  // Hindi/Punjabi dish transliteration hints so regional order requests match live menu cleanly
  const regionalKeywordMap: Array<[RegExp, string]> = [
    [/कोल्ड\s*कॉफी|ਕੋਲਡ\s*ਕੌਫੀ/u, "cold coffee"],
    [/कॉफी|ਕੌਫੀ/u, "coffee"],
    [/चाय|ਚਾਹ/u, "chai"],
    [/पनीर|ਪਨੀਰ/u, "paneer"],
    [/बर्गर|ਬਰਗਰ/u, "burger"],
    [/रैप|ਰੈਪ/u, "wrap"],
    [/फ्राइज|फ्राइज़|ਫਰਾਈਜ਼/u, "fries"],
    [/पास्ता|ਪਾਸਤਾ/u, "pasta"],
    [/लस्सी|ਲੱਸੀ/u, "lassi"],
    [/छोले|ਛੋਲੇ/u, "chole"],
    [/राजमा|ਰਾਜਮਾ/u, "rajma"],
    [/सैंडविच|ਸੈਂਡਵਿਚ/u, "sandwich"],
    [/चाट|ਚਾਟ/u, "chaat"],
  ];
  for (const [pattern, mapped] of regionalKeywordMap) {
    if (pattern.test(text) && !dishKeywords.includes(mapped)) {
      dishKeywords.push(mapped);
    }
  }

  return {
    maxPrice,
    dietary,
    spicyRequested,
    mildRequested,
    excludedAllergens: Array.from(excluded),
    allergenMentioned,
    wantsCombo,
    wantsPopular,
    wantsPrevious,
    wantsBeverage,
    wantsDessert,
    wantsToOrder,
    orderTypeHint,
    partySize,
    keywords: dishKeywords,
  };
}

/**
 * Server-side post-validation gate:
 * - Strips any hallucinated item_id not in the live DB catalog
 * - Strips any item with is_available === false
 * - Hydrates authoritative prices, ingredients, and allergens exclusively from PostgreSQL
 */
export function validateAndHydrateRecommendations(
  rawItems: Array<{ item_id: string; reason: string; spice_note?: string | null }>,
  rawCombos: Array<{ title: string; item_ids: string[]; combo_reason: string }>,
  availableById: Map<string, MenuItemDTO>,
  excludedAllergens: string[] = []
): {
  recommended_items: HydratedRecommendation[];
  suggested_combos: HydratedCombo[];
} {
  const excludedSet = new Set(excludedAllergens.map((a) => a.toLowerCase()));
  const seenIds = new Set<string>();

  const toHydrated = (
    item: MenuItemDTO,
    reason: string,
    spiceNote?: string | null
  ): HydratedRecommendation => ({
    item_id: item.id,
    slug: item.slug,
    name: item.name,
    category_name: item.category_name,
    base_price: item.base_price,
    image_url: item.image_url,
    dietary_type: item.dietary_type,
    spice_level: item.spice_level,
    prep_time_minutes: item.prep_time_minutes,
    allergens: item.allergens,
    ingredients: item.ingredients,
    reason,
    spice_note: spiceNote ?? null,
  });

  const recommended_items: HydratedRecommendation[] = [];
  for (const raw of rawItems) {
    if (!raw?.item_id || seenIds.has(raw.item_id)) continue;
    const dbItem = availableById.get(raw.item_id);
    if (!dbItem || !dbItem.is_available) continue;
    if (
      excludedSet.size > 0 &&
      dbItem.allergens.some((a) => excludedSet.has(a.toLowerCase()))
    ) {
      continue;
    }
    seenIds.add(dbItem.id);
    recommended_items.push(
      toHydrated(dbItem, raw.reason || dbItem.description, raw.spice_note)
    );
    if (recommended_items.length >= 4) break;
  }

  const suggested_combos: HydratedCombo[] = [];
  for (const combo of rawCombos) {
    if (!combo?.item_ids || combo.item_ids.length < 2) continue;
    const validItems: HydratedRecommendation[] = [];
    for (const id of combo.item_ids) {
      const dbItem = availableById.get(id);
      if (!dbItem || !dbItem.is_available) continue;
      if (
        excludedSet.size > 0 &&
        dbItem.allergens.some((a) => excludedSet.has(a.toLowerCase()))
      ) {
        continue;
      }
      validItems.push(toHydrated(dbItem, dbItem.category_name));
    }

    if (validItems.length >= 2) {
      const totalPaise = validItems.reduce(
        (sum, i) => sum + rupeesToPaise(i.base_price),
        0
      );
      suggested_combos.push({
        title: combo.title,
        reason: combo.combo_reason,
        total_price: paiseToRupees(totalPaise),
        items: validItems,
      });
    }
    if (suggested_combos.length >= 2) break;
  }

  return { recommended_items, suggested_combos };
}

/**
 * Server-side post-validation gate for AI-proposed order drafts.
 * - Never trusts prices, names, or availability from the model
 * - Strictly verifies item_id exists in live available DB catalog & obeys allergen exclusions
 * - Computes decimal-safe INR subtotal + estimated 5% GST exclusively on the server
 */
export function validateAndHydrateOrderDraft(
  rawDraft: {
    items?: Array<{ item_id: string; quantity?: number; notes?: string | null }>;
    order_type_hint?: OrderType | null;
    special_instructions?: string | null;
  } | null | undefined,
  availableById: Map<string, MenuItemDTO>,
  excludedAllergens: string[] = []
): HydratedOrderDraft | null {
  if (!rawDraft?.items || rawDraft.items.length === 0) return null;

  const excludedSet = new Set(excludedAllergens.map((a) => a.toLowerCase()));
  const merged = new Map<string, HydratedOrderDraftItem>();

  for (const line of rawDraft.items) {
    if (!line?.item_id) continue;
    const dbItem = availableById.get(line.item_id);
    if (!dbItem || !dbItem.is_available) continue;
    if (
      excludedSet.size > 0 &&
      dbItem.allergens.some((a) => excludedSet.has(a.toLowerCase()))
    ) {
      continue;
    }

    const qty = Math.max(1, Math.min(25, Math.round(Number(line.quantity ?? 1) || 1)));
    const existing = merged.get(dbItem.id);
    if (existing) {
      existing.quantity = Math.min(25, existing.quantity + qty);
      if (line.notes && !existing.notes) existing.notes = line.notes.slice(0, 160);
    } else {
      merged.set(dbItem.id, {
        item_id: dbItem.id,
        slug: dbItem.slug,
        name: dbItem.name,
        image_url: dbItem.image_url,
        dietary_type: dbItem.dietary_type,
        base_price: dbItem.base_price,
        quantity: qty,
        prep_time_minutes: dbItem.prep_time_minutes,
        notes: line.notes ? String(line.notes).slice(0, 160) : null,
      });
    }
    if (merged.size >= 8) break;
  }

  const items = Array.from(merged.values());
  if (items.length === 0) return null;

  const subtotalPaise = items.reduce(
    (sum, item) => sum + multiplyPaise(rupeesToPaise(item.base_price), item.quantity),
    0
  );
  const taxPaise = percentOfPaise(subtotalPaise, 5);
  const totalPaise = subtotalPaise + taxPaise;
  const maxPrep = items.reduce(
    (max, item) => Math.max(max, item.prep_time_minutes),
    10
  );

  const validOrderType =
    rawDraft.order_type_hint === "dine_in" ||
    rawDraft.order_type_hint === "takeaway" ||
    rawDraft.order_type_hint === "delivery"
      ? rawDraft.order_type_hint
      : null;

  return {
    items,
    subtotal: paiseToRupees(subtotalPaise),
    estimated_tax: paiseToRupees(taxPaise),
    estimated_total: paiseToRupees(totalPaise),
    estimated_prep_minutes: maxPrep,
    order_type_hint: validOrderType,
    special_instructions: rawDraft.special_instructions
      ? String(rawDraft.special_instructions).trim().slice(0, 200)
      : null,
  };
}

const NUMBER_WORD_MAP: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  ek: 1,
  ik: 1,
  two: 2,
  do: 2,
  three: 3,
  teen: 3,
  tinn: 3,
  four: 4,
  char: 4,
  chaar: 4,
  five: 5,
  paanch: 5,
  panj: 5,
  six: 6,
  एक: 1,
  दो: 2,
  तीन: 3,
  चार: 4,
  ਇੱਕ: 1,
  ਦੋ: 2,
  ਤਿੰਨ: 3,
};

function parseSegmentQuantity(segment: string): number {
  const digitMatch = segment.match(/(?:^|\s)(\d{1,2})\s*(?:x\s*)?(?=[a-z\u0900-\u097F\u0A00-\u0A7F])/i);
  if (digitMatch?.[1]) {
    const n = Number(digitMatch[1]);
    if (n >= 1 && n <= 20) return n;
  }
  const tokens = segment.toLowerCase().split(/\s+/);
  for (const tok of tokens) {
    const clean = tok.replace(/[^a-z\u0900-\u097F\u0A00-\u0A7F]/g, "");
    if (clean && NUMBER_WORD_MAP[clean] && clean !== "a" && clean !== "an") {
      return NUMBER_WORD_MAP[clean];
    }
  }
  return 1;
}

/**
 * Deterministically maps an explicit customer order request (e.g. "place a coffee order for me",
 * "order 2 cold coffee and 1 peri peri paneer wrap") to verified live menu items.
 */
export function extractOrderDraftFromMessage(
  message: string,
  livePool: MenuItemDTO[],
  constraints: ExtractedConstraints
): HydratedOrderDraft | null {
  if (!constraints.wantsToOrder || livePool.length === 0) return null;

  const excludedSet = new Set(constraints.excludedAllergens.map((a) => a.toLowerCase()));
  const safePool = livePool.filter(
    (item) =>
      item.is_available &&
      !item.allergens.some((a) => excludedSet.has(a.toLowerCase())) &&
      (constraints.maxPrice === null || item.base_price <= constraints.maxPrice)
  );
  if (safePool.length === 0) return null;

  const availableById = new Map(safePool.map((i) => [i.id, i]));
  const rawSegments = message
    .split(/\s*(?:,|\band\b|\baur\b|\bwith\b|\+|&|और|ਤੇ)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);
  const segments = rawSegments.length > 0 ? rawSegments : [message];

  const stopWords = new Set([
    "place", "an", "a", "the", "order", "for", "me", "please", "pls", "i",
    "want", "to", "would", "like", "can", "you", "get", "send", "book", "my",
    "some", "bhai", "yaar", "kar", "karo", "kardo", "do", "ek", "de", "mere",
    "liye", "ke", "le", "aao", "bhej", "mangwa", "one", "two", "three", "four",
    "five", "takeaway", "delivery", "dine", "in", "table",
  ]);

  const draftItems: Array<{ item_id: string; quantity: number }> = [];

  for (const segment of segments) {
    const segLower = segment.toLowerCase();
    const segTokens = segLower
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !stopWords.has(t) && !/^\d+$/.test(t));

    // Add mapped regional keywords for this segment
    const segKeywords = [...segTokens];
    const regionalHits: Array<[RegExp, string]> = [
      [/कोल्ड\s*कॉफी|ਕੋਲਡ\s*ਕੌਫੀ/u, "cold"],
      [/कॉफी|ਕੌਫੀ/u, "coffee"],
      [/चाय|ਚਾਹ/u, "chai"],
      [/पनीर|ਪਨੀਰ/u, "paneer"],
      [/बर्गर|ਬਰਗਰ/u, "burger"],
      [/रैप|ਰੈਪ/u, "wrap"],
      [/फ्राइज|फ्राइज़|ਫਰਾਈਜ਼/u, "fries"],
      [/पास्ता|ਪਾਸਤਾ/u, "pasta"],
      [/लस्सी|ਲੱਸੀ/u, "lassi"],
    ];
    for (const [re, kw] of regionalHits) {
      if (re.test(segment)) segKeywords.push(kw);
    }

    if (segKeywords.length === 0) continue;

    let bestItem: MenuItemDTO | null = null;
    let bestScore = 0;

    for (const item of safePool) {
      const nameLower = item.name.toLowerCase();
      const catLower = item.category_name.toLowerCase();
      const descLower = item.description.toLowerCase();
      let score = 0;

      if (segLower.includes(nameLower)) score += 180;
      for (const kw of segKeywords) {
        if (nameLower.includes(kw)) score += 55;
        else if (catLower.includes(kw)) score += 25;
        else if (descLower.includes(kw)) score += 12;
      }

      if (score > 0) {
        score += item.popularity_score * 0.25 + (item.is_bestseller ? 12 : 0);
      }

      if (score > bestScore) {
        bestScore = score;
        bestItem = item;
      }
    }

    if (bestItem && bestScore >= 40) {
      draftItems.push({
        item_id: bestItem.id,
        quantity: parseSegmentQuantity(segment),
      });
    }
  }

  // Fallback if user asked to place an order with general descriptors (e.g. "order something spicy")
  if (draftItems.length === 0 && (constraints.keywords.length > 0 || constraints.wantsBeverage || constraints.wantsDessert || constraints.spicyRequested)) {
    const topMatch = [...safePool].sort((a, b) => b.popularity_score - a.popularity_score)[0];
    if (topMatch) {
      draftItems.push({ item_id: topMatch.id, quantity: parseSegmentQuantity(message) });
    }
  }

  return validateAndHydrateOrderDraft(
    {
      items: draftItems,
      order_type_hint: constraints.orderTypeHint,
    },
    availableById,
    constraints.excludedAllergens
  );
}

/**
 * Deterministic multilingual fallback engine using live PostgreSQL menu items.
 * Guarantees helpful, accurate, non-hallucinated responses even when Gemini is unavailable.
 */
export function runDeterministicFoodFallback(params: {
  message: string;
  languageMode: LanguageMode;
  availableItems: MenuItemDTO[];
  customerContext?: CustomerAiContext;
  cartItemIds?: string[];
  startedAtMs?: number;
}): FoodAssistantResponse {
  const startedAt = params.startedAtMs ?? Date.now();
  const lang = detectCustomerLanguage(params.message, params.languageMode);
  const constraints = extractQueryConstraints(
    params.message,
    params.customerContext?.allergens ?? []
  );

  const livePool = params.availableItems.filter((item) => item.is_available);
  const excludedSet = new Set(constraints.excludedAllergens);
  const cartSet = new Set(params.cartItemIds ?? []);

  const filtered = livePool.filter((item) => {
    if (
      excludedSet.size > 0 &&
      item.allergens.some((a) => excludedSet.has(a.toLowerCase()))
    ) {
      return false;
    }
    if (constraints.maxPrice !== null && item.base_price > constraints.maxPrice) {
      return false;
    }
    if (constraints.dietary) {
      if (constraints.dietary === "veg") {
        if (item.dietary_type !== "veg" && item.dietary_type !== "vegan") {
          return false;
        }
      } else if (item.dietary_type !== constraints.dietary) {
        return false;
      }
    }
    if (
      constraints.spicyRequested &&
      item.spice_level !== "spicy" &&
      item.spice_level !== "extra_spicy" &&
      item.spice_level !== "medium"
    ) {
      return false;
    }
    if (
      constraints.mildRequested &&
      (item.spice_level === "spicy" || item.spice_level === "extra_spicy")
    ) {
      return false;
    }
    return true;
  });

  // Score candidates by keyword, category intent, spice exactness, and popularity
  const scored = filtered
    .map((item) => {
      let score = item.popularity_score;
      const haystack = `${item.name} ${item.description} ${item.category_name} ${item.ingredients.join(" ")}`.toLowerCase();

      for (const kw of constraints.keywords) {
        if (haystack.includes(kw)) score += 45;
      }
      if (constraints.spicyRequested && item.spice_level === "spicy") score += 25;
      if (constraints.spicyRequested && item.spice_level === "extra_spicy") score += 20;
      if (
        constraints.wantsBeverage &&
        (item.category_slug.includes("cold-brews") ||
          item.category_slug.includes("chai"))
      ) {
        score += 50;
      }
      if (
        constraints.wantsDessert &&
        item.category_slug.includes("desserts")
      ) {
        score += 50;
      }
      if (
        constraints.partySize === "group" &&
        item.dietary_tags.includes("group-sharing")
      ) {
        score += 35;
      }
      if (cartSet.has(item.id)) score -= 40; // prefer complementary items not already in cart
      if (item.is_bestseller) score += 10;

      return { item, score };
    })
    .sort((a, b) => b.score - a.score);

  let topItems = scored.slice(0, 3).map((s) => s.item);
  let relaxedNote = false;

  // If strict filters yielded zero matches, relax budget/spice while strictly preserving allergen safety!
  if (topItems.length === 0) {
    relaxedNote = true;
    topItems = livePool
      .filter(
        (item) =>
          !item.allergens.some((a) => excludedSet.has(a.toLowerCase())) &&
          (!constraints.dietary ||
            item.dietary_type === constraints.dietary ||
            (constraints.dietary === "veg" && item.dietary_type === "vegan"))
      )
      .sort((a, b) => a.base_price - b.base_price)
      .slice(0, 3);
  }

  const availableById = new Map(livePool.map((i) => [i.id, i]));
  const rawRecs = topItems.map((item) => ({
    item_id: item.id,
    reason: item.is_bestseller
      ? `Popular ${item.category_name} pick • ₹${item.base_price}`
      : `${item.category_name} • Prep ~${item.prep_time_minutes} mins`,
    spice_note:
      item.spice_level === "spicy" || item.spice_level === "extra_spicy"
        ? `Spice: ${item.spice_level.replace("_", " ")}`
        : null,
  }));

  // Optional combo suggestion if customer asked for combo / couple / group / pairing
  const rawCombos: Array<{
    title: string;
    item_ids: string[];
    combo_reason: string;
  }> = [];
  if (constraints.wantsCombo || constraints.partySize === "couple" || constraints.partySize === "group") {
    const main = topItems.find(
      (i) =>
        !i.category_slug.includes("cold-brews") &&
        !i.category_slug.includes("chai")
    );
    const drink = livePool.find(
      (i) =>
        (i.category_slug.includes("cold-brews") ||
          i.category_slug.includes("chai")) &&
        !i.allergens.some((a) => excludedSet.has(a.toLowerCase()))
    );
    if (main && drink) {
      rawCombos.push({
        title: `${main.name} + ${drink.name}`,
        item_ids: [main.id, drink.id],
        combo_reason:
          lang === "hi"
            ? "खाने और ड्रिंक की बेहतरीन जोड़ी!"
            : lang === "pa"
            ? "ਖਾਣੇ ਅਤੇ ਡ੍ਰਿੰਕ ਦੀ ਵਧੀਆ ਜੋੜੀ!"
            : lang === "hinglish"
            ? "Mast main dish aur chilled/hot drink pairing!"
            : "Balanced signature main and beverage pairing from our live menu.",
      });
    }
  }

  const validated = validateAndHydrateRecommendations(
    rawRecs,
    rawCombos,
    availableById,
    constraints.excludedAllergens
  );

  const orderDraft = extractOrderDraftFromMessage(
    params.message,
    livePool,
    constraints
  );

  const dishListSummary = validated.recommended_items
    .map((d) => `${d.name} (₹${d.base_price})`)
    .join(", ");

  let replyText = "";
  if (orderDraft && orderDraft.items.length > 0) {
    const orderSummary = orderDraft.items
      .map((i) => `${i.quantity}x ${i.name} (₹${i.base_price})`)
      .join(", ");
    replyText =
      lang === "hi"
        ? `बिल्कुल! मैंने आपका ऑर्डर तैयार कर दिया है: ${orderSummary} (अनुमानित कुल ₹${orderDraft.estimated_total} GST सहित)। कृपया नीचे दिए गए कार्ड की जाँच करें और 'Confirm & Place Order' पर टैप करें!`
        : lang === "pa"
        ? `ਬਿਲਕੁਲ! ਮੈਂ ਤੁਹਾਡਾ ਆਰਡਰ ਤਿਆਰ ਕਰ ਦਿੱਤਾ ਹੈ: ${orderSummary} (ਅੰਦਾਜ਼ਨ ਕੁੱਲ ₹${orderDraft.estimated_total} GST ਸਮੇਤ)। ਕਿਰਪਾ ਕਰਕੇ ਹੇਠਾਂ ਦਿੱਤੇ ਕਾਰਡ ਦੀ ਜਾਂਚ ਕਰੋ ਅਤੇ 'Confirm & Place Order' 'ਤੇ ਟੈਪ ਕਰੋ!`
        : lang === "hinglish"
        ? `Done! Maine aapka order ready kar diya hai: ${orderSummary} (approx total ₹${orderDraft.estimated_total} incl. GST). Neeche order card check karke 'Confirm & Place Order' tap kar do!`
        : `I've prepared your order: ${orderSummary} (estimated total ₹${orderDraft.estimated_total} incl. GST). Please review your details below and tap Confirm & Place Order!`;
  } else if (validated.recommended_items.length === 0) {
    replyText =
      lang === "hi"
        ? "माफ़ कीजिए, अभी आपकी सभी शर्तों के अनुसार कोई उपलब्ध डिश नहीं मिली। कृपया बजट या फ़िल्टर थोड़ा बदलकर देखें।"
        : lang === "pa"
        ? "ਮਾਫ਼ ਕਰਨਾ, ਇਸ ਵੇਲੇ ਤੁਹਾਡੀਆਂ ਸਾਰੀਆਂ ਸ਼ਰਤਾਂ ਮੁਤਾਬਕ ਕੋਈ ਉਪਲਬਧ ਡਿਸ਼ ਨਹੀਂ ਮਿਲੀ। ਕਿਰਪਾ ਕਰਕੇ ਫਿਲਟਰ ਬਦਲ ਕੇ ਦੁਬਾਰਾ ਪੁੱਛੋ।"
        : lang === "hinglish"
        ? "Sorry yaar, aapke exact filters ke saath abhi koi available dish nahi mili. Thoda budget ya filter adjust karke try karo!"
        : "Sorry, I couldn't find an available dish matching all of those exact constraints right now. Try relaxing one filter or ask for our chef's bestsellers.";
  } else if (relaxedNote) {
    replyText =
      lang === "hi"
        ? `आपके सटीक फ़िल्टर के अनुसार सीधी डिश नहीं मिली, लेकिन हमारे लाइव मेनू से ये सबसे करीबी उपलब्ध विकल्प हैं: ${dishListSummary}।`
        : lang === "pa"
        ? `ਤੁਹਾਡੇ ਸਹੀ ਫਿਲਟਰ ਮੁਤਾਬਕ ਡਿਸ਼ ਨਹੀਂ ਮਿਲੀ, ਪਰ ਸਾਡੇ ਲਾਈਵ ਮੇਨੂ ਵਿੱਚੋਂ ਇਹ ਸਭ ਤੋਂ ਵਧੀਆ ਨੇੜਲੇ ਵਿਕਲਪ ਹਨ: ${dishListSummary}।`
        : lang === "hinglish"
        ? `Exact match nahi mila, par hamare live menu se yeh closest available options best rahenge: ${dishListSummary}.`
        : `I didn't find an exact match for every constraint, so here are the closest available options from our live menu (while respecting your allergen safety): ${dishListSummary}.`;
  } else {
    replyText =
      lang === "hi"
        ? `Urban Zaika Café के लाइव मेनू से आपके लिए ये बेहतरीन उपलब्ध विकल्प हैं: ${dishListSummary}। आप किसी भी डिश को नीचे से सीधे कार्ट में जोड़ सकते हैं!`
        : lang === "pa"
        ? `Urban Zaika Café ਦੇ ਲਾਈਵ ਮੇਨੂ ਵਿੱਚੋਂ ਤੁਹਾਡੇ ਲਈ ਇਹ ਵਧੀਆ ਉਪਲਬਧ ਵਿਕਲਪ ਹਨ: ${dishListSummary}। ਤੁਸੀਂ ਹੇਠਾਂ ਦਿੱਤੇ ਕਾਰਡ ਤੋਂ ਸਿੱਧਾ ਕਾਰਟ ਵਿੱਚ ਸ਼ਾਮਲ ਕਰ ਸਕਦੇ ਹੋ!`
        : lang === "hinglish"
        ? `Urban Zaika Café ke live menu se aapke liye yeh mast available picks hain: ${dishListSummary}. Neeche cards se seedha cart mein add kar sakte ho!`
        : `Here are my top available recommendations from Urban Zaika Café's live menu: ${dishListSummary}. Tap any card below to customise or add it to your cart.`;
  }

  return {
    detected_language: lang,
    reply_text: replyText,
    recommended_items: validated.recommended_items,
    suggested_combos: validated.suggested_combos,
    order_draft: orderDraft,
    allergen_warning: constraints.allergenMentioned
      ? ALLERGEN_DISCLAIMER[lang]
      : null,
    follow_up_prompts: STARTER_PROMPTS[lang].slice(0, 3),
    used_fallback: true,
    latency_ms: Date.now() - startedAt,
  };
}

/**
 * Primary Gemini AI Food Assistant orchestrator.
 * Grounded strictly on live PostgreSQL menu records, with schema enforcement,
 * post-validation anti-hallucination gate, and deterministic multilingual fallback.
 */
export async function generateFoodAssistantReply(params: {
  message: string;
  languageMode: LanguageMode;
  restaurantName: string;
  availableItems: MenuItemDTO[];
  activeOffers: PublicOfferDTO[];
  history: ChatHistoryTurn[];
  customerContext?: CustomerAiContext;
  cartItemIds?: string[];
}): Promise<FoodAssistantResponse> {
  const startedAt = Date.now();
  const { geminiApiKey, geminiModel } = getServerEnv();
  const liveAvailable = params.availableItems.filter((i) => i.is_available);

  if (
    !geminiApiKey ||
    geminiApiKey.includes("your-google-gemini-api-key") ||
    liveAvailable.length === 0
  ) {
    return runDeterministicFoodFallback({
      message: params.message,
      languageMode: params.languageMode,
      availableItems: liveAvailable,
      customerContext: params.customerContext,
      cartItemIds: params.cartItemIds,
      startedAtMs: startedAt,
    });
  }

  const detectedHint = detectCustomerLanguage(params.message, params.languageMode);
  const constraints = extractQueryConstraints(
    params.message,
    params.customerContext?.allergens ?? []
  );

  // Compact verified catalog JSON (~1.5k tokens for 50 items)
  const catalogContext = liveAvailable.map((i) => ({
    id: i.id,
    name: i.name,
    cat: i.category_name,
    price: i.base_price,
    diet: i.dietary_type,
    spice: i.spice_level,
    prep: i.prep_time_minutes,
    allergens: i.allergens,
    ingredients: i.ingredients.slice(0, 6),
    tags: i.dietary_tags,
    bestseller: i.is_bestseller,
    serving: i.serving_size,
  }));

  const offersContext = params.activeOffers.slice(0, 6).map((o) => ({
    code: o.code,
    title: o.title,
    min: o.min_order_amount,
  }));

  const cartNames = liveAvailable
    .filter((i) => (params.cartItemIds ?? []).includes(i.id))
    .map((i) => i.name);

  const languageDirective =
    params.languageMode === "auto"
      ? `Auto-detect the customer's language from their message (English='en', Hindi Devanagari='hi', Romanized Hinglish='hinglish', Punjabi Gurmukhi/Roman='pa'; detected hint: '${detectedHint}') and reply naturally in THAT exact language.`
      : `Respond strictly in language '${params.languageMode}' (en=English, hi=Hindi Devanagari, hinglish=Romanized Hinglish, pa=Punjabi Gurmukhi).`;

  const systemInstruction = `You are Zaika AI, the friendly, knowledgeable multilingual food concierge for ${params.restaurantName} (currency INR ₹).

STRICT SAFETY & GROUNDING RULES:
1. ${languageDirective}
2. ONLY recommend items present in the VERIFIED_LIVE_MENU below. NEVER invent dish names, prices, or ingredients.
3. Every item in VERIFIED_LIVE_MENU is currently available; never invent unavailable dishes.
4. NEVER claim any dish is "100% allergen-free" or give medical advice. If the guest mentions an allergy or has profile allergens (${JSON.stringify(
    params.customerContext?.allergens ?? []
  )}), exclude items listing that allergen AND populate allergen_warning with a polite shared-kitchen notice in their language.
5. NEVER claim an order is ALREADY placed or paid. When the guest explicitly asks to place/book/order food or drinks (e.g. "place a coffee order for me", "order 2 cold coffees and fries", "ek masala chai order kar do"), populate \`order_draft\` with verified \`item_id\`(s) and \`quantity\` from VERIFIED_LIVE_MENU and politely ask them to review and tap "Confirm & Place Order" on the order card below. For normal browsing/recommendations without an order request, omit \`order_draft\`.
6. Support budget filtering, veg/non-veg/vegan preferences, spice levels, solo/couple/group recommendations, ingredient explanations, combos, complementary pairings (current cart: ${JSON.stringify(
    cartNames
  )}), and past-order favourites (${JSON.stringify(
    params.customerContext?.past_ordered_dish_names ?? []
  )}).
7. Keep reply_text warm, concise (2–4 sentences), and appetizing. Return 1 to 4 verified item_id recommendations when relevant.

ACTIVE_OFFERS: ${JSON.stringify(offersContext)}
VERIFIED_LIVE_MENU: ${JSON.stringify(catalogContext)}`;

  try {
    const ai = new GoogleGenAI({ apiKey: geminiApiKey });

    const conversationContents = [
      ...params.history.slice(-8).map((turn) => ({
        role: turn.role === "assistant" ? ("model" as const) : ("user" as const),
        parts: [{ text: turn.content }],
      })),
      {
        role: "user" as const,
        parts: [{ text: params.message }],
      },
    ];

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    const response = await Promise.race([
      ai.models.generateContent({
        model: geminiModel,
        contents: conversationContents,
        config: {
          systemInstruction,
          temperature: 0.4,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detected_language: {
                type: Type.STRING,
                enum: ["en", "hi", "hinglish", "pa"],
              },
              reply_text: { type: Type.STRING },
              recommended_items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    item_id: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    spice_note: { type: Type.STRING },
                  },
                  required: ["item_id", "reason"],
                },
              },
              suggested_combos: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    item_ids: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    combo_reason: { type: Type.STRING },
                  },
                  required: ["title", "item_ids", "combo_reason"],
                },
              },
              order_draft: {
                type: Type.OBJECT,
                properties: {
                  items: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        item_id: { type: Type.STRING },
                        quantity: { type: Type.INTEGER },
                        notes: { type: Type.STRING },
                      },
                      required: ["item_id", "quantity"],
                    },
                  },
                  order_type_hint: {
                    type: Type.STRING,
                    enum: ["dine_in", "takeaway", "delivery"],
                  },
                  special_instructions: { type: Type.STRING },
                },
                required: ["items"],
              },
              allergen_warning: { type: Type.STRING },
              follow_up_prompts: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ["detected_language", "reply_text", "recommended_items"],
          },
        },
      }),
      new Promise<never>((_, reject) => {
        controller.signal.addEventListener("abort", () =>
          reject(new Error("Gemini request timed out"))
        );
      }),
    ]);
    clearTimeout(timeoutId);

    const rawText = response.text;
    if (!rawText) {
      throw new Error("Empty Gemini response");
    }

    const parsed = JSON.parse(rawText) as {
      detected_language?: SupportedLanguage;
      reply_text?: string;
      recommended_items?: Array<{
        item_id: string;
        reason: string;
        spice_note?: string;
      }>;
      suggested_combos?: Array<{
        title: string;
        item_ids: string[];
        combo_reason: string;
      }>;
      order_draft?: {
        items?: Array<{
          item_id: string;
          quantity?: number;
          notes?: string | null;
        }>;
        order_type_hint?: OrderType | null;
        special_instructions?: string | null;
      } | null;
      allergen_warning?: string;
      follow_up_prompts?: string[];
    };

    const finalLang: SupportedLanguage =
      params.languageMode !== "auto"
        ? params.languageMode
        : parsed.detected_language &&
          ["en", "hi", "hinglish", "pa"].includes(parsed.detected_language)
        ? parsed.detected_language
        : detectedHint;

    const availableById = new Map(liveAvailable.map((i) => [i.id, i]));
    const hydrated = validateAndHydrateRecommendations(
      parsed.recommended_items ?? [],
      parsed.suggested_combos ?? [],
      availableById,
      constraints.excludedAllergens
    );

    let hydratedOrderDraft = validateAndHydrateOrderDraft(
      parsed.order_draft,
      availableById,
      constraints.excludedAllergens
    );
    if (!hydratedOrderDraft && constraints.wantsToOrder) {
      hydratedOrderDraft = extractOrderDraftFromMessage(
        params.message,
        liveAvailable,
        constraints
      );
    }

    const allergenWarning = constraints.allergenMentioned
      ? parsed.allergen_warning || ALLERGEN_DISCLAIMER[finalLang]
      : parsed.allergen_warning || null;

    return {
      detected_language: finalLang,
      reply_text:
        parsed.reply_text?.trim() ||
        "Here are some fresh options from Urban Zaika Café!",
      recommended_items: hydrated.recommended_items,
      suggested_combos: hydrated.suggested_combos,
      order_draft: hydratedOrderDraft,
      allergen_warning: allergenWarning,
      follow_up_prompts:
        parsed.follow_up_prompts && parsed.follow_up_prompts.length > 0
          ? parsed.follow_up_prompts.slice(0, 3)
          : STARTER_PROMPTS[finalLang].slice(0, 3),
      used_fallback: false,
      latency_ms: Date.now() - startedAt,
    };
  } catch {
    return runDeterministicFoodFallback({
      message: params.message,
      languageMode: params.languageMode,
      availableItems: liveAvailable,
      customerContext: params.customerContext,
      cartItemIds: params.cartItemIds,
      startedAtMs: startedAt,
    });
  }
}
