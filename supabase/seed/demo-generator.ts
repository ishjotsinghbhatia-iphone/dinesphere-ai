import crypto from "crypto";
import {
  DEMO_CATEGORIES,
  DEMO_COUPONS,
  DEMO_INVENTORY,
  DEMO_MENU_ITEMS,
  buildDemoTables,
} from "./demo-catalog";
import {
  multiplyPaise,
  paiseToRupees,
  percentOfPaise,
  rupeesToPaise,
} from "../../src/lib/billing/money";
import type {
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentProvider,
  SupportedLanguage,
} from "../../src/types/domain";

/** Deterministic PRNG (Mulberry32) so generated demo datasets are reproducible. */
function createRng(seed: number) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicUuid(namespace: string, index: number): string {
  const hash = crypto
    .createHash("sha256")
    .update(`dinesphere-demo:${namespace}:${index}`)
    .digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(
    13,
    16
  )}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

const FIRST_NAMES = [
  "Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Reyansh", "Kabir", "Rohan",
  "Ishaan", "Siddharth", "Dev", "Karan", "Pranav", "Harsh", "Manav", "Nikhil",
  "Aanya", "Diya", "Ananya", "Saanvi", "Meera", "Priya", "Kavya", "Riya",
  "Neha", "Simran", "Gurpreet", "Harleen", "Tanvi", "Pooja", "Shruti", "Nisha",
  "Jaspreet", "Manpreet", "Sukhman", "Taran", "Varun", "Kunal", "Sneha", "Aditi",
];

const LAST_NAMES = [
  "Sharma", "Verma", "Patel", "Reddy", "Nair", "Iyer", "Kapoor", "Malhotra",
  "Gill", "Sandhu", "Kaur", "Singh", "Bhatia", "Deshmukh", "Kulkarni", "Joshi",
  "Mehta", "Agarwal", "Chopra", "Bansal", "Rao", "Menon", "Gupta", "Khanna",
];

const REVIEW_COMMENTS_POSITIVE = [
  "Peri Peri Paneer Wrap and Classic Cold Coffee are unbeatable! Quick service too.",
  "Loved the Kulhad Masala Chai and Bombay grilled sandwich. Great vibe in Indiranagar.",
  "Smoky Paneer Tikka bowl was rich and creamy, and the live order tracker worked smoothly.",
  "Best Crunchy Paneer Makhani Burger in the neighborhood. Fries stayed crispy!",
  "Gulab Jamun Cheesecake is a must-try! Friendly staff and super clean QR ordering.",
  "Ordered Pindi Chole Kulcha and Mango Lassi — authentic Punjabi taste!",
  "Great vegan options like Falafel Wrap and Rajma Chawal. Allergen tags were super helpful.",
  "Makhani Penne Pasta hits the spot every single time. Fast takeaway pickup.",
  "The AI food assistant helped me pick spicy dishes in Hinglish. Really fun experience!",
  "Awesome ambience, great filter kaapi, and instant digital GST bill on my phone.",
];

const REVIEW_COMMENTS_MIXED = [
  "Food taste was fantastic, though evening rush added ~5 minutes to prep time.",
  "Loved the wraps and cold brew; would appreciate slightly hotter fries on delivery.",
  "Great spice levels and generous portions. Seating gets busy on Saturday evenings.",
];

export interface GeneratedDemoDataset {
  categories: (typeof DEMO_CATEGORIES)[number][];
  menuItems: (typeof DEMO_MENU_ITEMS)[number][];
  tables: Array<{
    id: string;
    table_number: string;
    label: string;
    zone: string;
    capacity: number;
    qr_token: string;
    status: "available" | "occupied" | "billing";
  }>;
  coupons: (typeof DEMO_COUPONS)[number][];
  inventory: (typeof DEMO_INVENTORY)[number][];
  customers: Array<{
    id: string;
    full_name: string;
    email: string;
    phone: string;
    preferred_language: SupportedLanguage;
    dietary_preferences: string[];
    allergens: string[];
    spice_preference: "mild" | "medium" | "spicy" | "extra_spicy";
    segment: "new" | "regular" | "vip" | "at_risk";
    total_orders: number;
    total_spent: number;
    last_order_at: string | null;
    loyalty_points: number;
    loyalty_tier: "bronze" | "silver" | "gold" | "platinum";
  }>;
  orders: Array<{
    id: string;
    order_number: string;
    order_type: OrderType;
    status: OrderStatus;
    customer_id: string;
    customer_name: string;
    customer_phone: string;
    table_id: string | null;
    subtotal: number;
    discount_amount: number;
    coupon_code: string | null;
    taxable_amount: number;
    cgst_amount: number;
    sgst_amount: number;
    service_charge_amount: number;
    delivery_fee_amount: number;
    grand_total: number;
    payment_status: "paid" | "unpaid";
    payment_method: PaymentMethod;
    payment_provider: PaymentProvider;
    special_instructions: string | null;
    estimated_prep_minutes: number;
    placed_at: string;
    completed_at: string | null;
    invoice_number: string;
    items: Array<{
      menu_item_slug: string;
      item_name: string;
      variant_name: string | null;
      quantity: number;
      unit_price: number;
      line_total: number;
    }>;
  }>;
  reviews: Array<{
    id: string;
    order_id: string;
    customer_id: string;
    menu_item_slug: string;
    reviewer_name: string;
    rating: number;
    food_rating: number;
    service_rating: number;
    comment: string;
    created_at: string;
  }>;
}

/**
 * Generates the complete synthetic Urban Zaika Café dataset (100% pure veg/vegan):
 * - 8 categories, 40 pure veg/vegan menu items, 20 tables, 10 coupons, 25 inventory items
 * - 100 customers with loyalty & preferences
 * - 300 historical orders (with realistic hourly peaks & combo affinities)
 * - 50 verified customer reviews
 */
export function generateSyntheticDemoDataset(
  referenceNow = new Date()
): GeneratedDemoDataset {
  const rng = createRng(20261207);
  const pick = <T,>(arr: readonly T[]): T =>
    arr[Math.floor(rng() * arr.length)];

  // 1. Tables (20)
  const rawTables = buildDemoTables();
  const tables = rawTables.map((t, i) => ({
    id: deterministicUuid("table", i + 1),
    ...t,
    qr_token: `uzc_t${String(i + 1).padStart(2, "0")}_${crypto
      .createHash("sha256")
      .update(`urban-zaika-qr:${t.table_number}`)
      .digest("hex")
      .slice(0, 16)}`,
    status: (i < 3 ? "occupied" : "available") as
      | "available"
      | "occupied"
      | "billing",
  }));

  // 2. Customers (100)
  const languages: SupportedLanguage[] = ["en", "en", "hinglish", "hinglish", "hi", "pa"];
  const spices: ("mild" | "medium" | "spicy" | "extra_spicy")[] = [
    "mild",
    "medium",
    "spicy",
    "extra_spicy",
  ];
  const dietSets = [
    ["veg"],
    ["veg", "high-protein"],
    ["veg", "spicy-lover"],
    ["vegan"],
    ["veg", "comfort-classic"],
    ["veg", "gluten-free"],
  ];
  const allergenSets = [[], [], [], ["nuts"], ["dairy"], ["gluten"]];

  const customers = Array.from({ length: 100 }, (_, i) => {
    const first = FIRST_NAMES[i % FIRST_NAMES.length];
    const last = LAST_NAMES[(i * 7 + 3) % LAST_NAMES.length];
    const fullName = `${first} ${last}`;
    const email = `${first.toLowerCase()}.${last.toLowerCase()}${i + 1}@demo.urbanzaika.in`;
    const phone = `+91 98${String(10000000 + i * 7919).slice(0, 8)}`;

    return {
      id: deterministicUuid("customer", i + 1),
      full_name: fullName,
      email,
      phone,
      preferred_language: pick(languages),
      dietary_preferences: pick(dietSets),
      allergens: pick(allergenSets),
      spice_preference: pick(spices),
      segment: "new" as "new" | "regular" | "vip" | "at_risk",
      total_orders: 0,
      total_spent: 0,
      last_order_at: null as string | null,
      loyalty_points: 0,
      loyalty_tier: "bronze" as "bronze" | "silver" | "gold" | "platinum",
    };
  });

  const itemBySlug = new Map(DEMO_MENU_ITEMS.map((m) => [m.slug, m]));

  // Weighted hourly distribution: lunch peak (12-14), afternoon lull (15-17), evening peak (18-22)
  const HOUR_WEIGHTS = [
    { hour: 9, weight: 2 },
    { hour: 10, weight: 4 },
    { hour: 11, weight: 6 },
    { hour: 12, weight: 12 },
    { hour: 13, weight: 15 },
    { hour: 14, weight: 10 },
    { hour: 15, weight: 4 },
    { hour: 16, weight: 4 },
    { hour: 17, weight: 9 },
    { hour: 18, weight: 14 },
    { hour: 19, weight: 18 },
    { hour: 20, weight: 20 },
    { hour: 21, weight: 16 },
    { hour: 22, weight: 8 },
  ];
  const totalHourWeight = HOUR_WEIGHTS.reduce((s, h) => s + h.weight, 0);

  function sampleHour(): number {
    let r = rng() * totalHourWeight;
    for (const h of HOUR_WEIGHTS) {
      r -= h.weight;
      if (r <= 0) return h.hour;
    }
    return 19;
  }

  // Intentional combo pairings so analytics & AI insights surface real patterns
  const POPULAR_COMBOS: [string, string][] = [
    ["classic-cafe-cold-coffee", "crunchy-paneer-makhani-burger"],
    ["classic-cafe-cold-coffee", "crispy-aloo-tikki-brioche-burger"],
    ["peri-peri-paneer-wrap", "peri-peri-masala-fries"],
    ["kulhad-adrak-masala-chai", "bombay-masala-grilled-sandwich"],
    ["smoky-paneer-tikka-bowl", "gulab-jamun-biscoff-cheesecake"],
  ];

  const usableCoupons = DEMO_COUPONS.filter((c) => c.code !== "VIP25");

  // 3. Orders (300 historical orders across past 60 days; last 4 are active live orders)
  const orders: GeneratedDemoDataset["orders"] = [];

  for (let i = 0; i < 300; i++) {
    const isLiveActive = i >= 296; // 4 active orders for live KDS/tracking showcase
    const daysAgo = isLiveActive ? 0 : Math.floor(rng() * 60);
    const placedDate = new Date(referenceNow.getTime());

    if (isLiveActive) {
      placedDate.setMinutes(placedDate.getMinutes() - (300 - i) * 7);
    } else {
      placedDate.setDate(placedDate.getDate() - daysAgo);
      placedDate.setHours(sampleHour(), Math.floor(rng() * 60), 0, 0);
    }

    // Skew customers so ~25% are VIP/regular repeat customers and ~35% are 1-time visitors
    const customerIndex =
      rng() < 0.55
        ? Math.floor(rng() * 35)
        : 35 + Math.floor(rng() * 65);
    const customer = customers[customerIndex];

    const typeRoll = rng();
    const orderType: OrderType = isLiveActive
      ? i % 2 === 0
        ? "dine_in"
        : "takeaway"
      : typeRoll < 0.58
      ? "dine_in"
      : typeRoll < 0.84
      ? "takeaway"
      : "delivery";

    const table =
      orderType === "dine_in"
        ? isLiveActive
          ? tables[i % 3]
          : pick(tables)
        : null;

    // Build order basket (1–4 items, 40% seeded from popular combos)
    const chosenSlugs = new Set<string>();
    if (rng() < 0.42) {
      const combo = pick(POPULAR_COMBOS);
      chosenSlugs.add(combo[0]);
      chosenSlugs.add(combo[1]);
    }
    const targetCount = 1 + Math.floor(rng() * 3);
    while (chosenSlugs.size < targetCount) {
      const m = pick(DEMO_MENU_ITEMS);
      chosenSlugs.add(m.slug);
    }

    let subtotalPaise = 0;
    let maxPrep = 10;
    const orderItems = Array.from(chosenSlugs).map((slug) => {
      const m = itemBySlug.get(slug)!;
      const qty = rng() < 0.78 ? 1 : 2;
      const variant = m.variants?.[0] ?? null;
      const unitPaise = rupeesToPaise(
        m.base_price + (variant?.price_delta ?? 0)
      );
      const linePaise = multiplyPaise(unitPaise, qty);
      subtotalPaise += linePaise;
      if (m.prep_time_minutes > maxPrep) maxPrep = m.prep_time_minutes;

      return {
        menu_item_slug: m.slug,
        item_name: m.name,
        variant_name: variant?.name ?? null,
        quantity: qty,
        unit_price: paiseToRupees(unitPaise),
        line_total: paiseToRupees(linePaise),
      };
    });

    // Optional coupon application (~24% of orders)
    let discountPaise = 0;
    let couponCode: string | null = null;
    if (rng() < 0.24) {
      const candidate = pick(usableCoupons);
      if (
        subtotalPaise >= rupeesToPaise(candidate.min_order_amount) &&
        candidate.applicable_order_types.includes(orderType)
      ) {
        couponCode = candidate.code;
        if (candidate.discount_type === "flat") {
          discountPaise = Math.min(
            subtotalPaise,
            rupeesToPaise(candidate.discount_value)
          );
        } else {
          const pctOff = percentOfPaise(subtotalPaise, candidate.discount_value);
          const cap = candidate.max_discount_amount
            ? rupeesToPaise(candidate.max_discount_amount)
            : pctOff;
          discountPaise = Math.min(subtotalPaise, pctOff, cap);
        }
      }
    }

    const taxablePaise = Math.max(0, subtotalPaise - discountPaise);
    const cgstPaise = percentOfPaise(taxablePaise, 2.5);
    const sgstPaise = percentOfPaise(taxablePaise, 2.5);
    const deliveryPaise =
      orderType === "delivery" && taxablePaise < rupeesToPaise(499)
        ? rupeesToPaise(40)
        : 0;
    const grandTotalPaise = taxablePaise + cgstPaise + sgstPaise + deliveryPaise;

    const liveStatuses: OrderStatus[] = ["pending", "accepted", "preparing", "ready"];
    const status: OrderStatus = isLiveActive
      ? liveStatuses[i - 296]
      : rng() < 0.04
      ? "cancelled"
      : "completed";

    const paymentStatus: "paid" | "unpaid" =
      status === "completed" ? "paid" : "unpaid";

    const payRoll = rng();
    const paymentMethod: PaymentMethod =
      payRoll < 0.58 ? "upi" : payRoll < 0.85 ? "cash" : "card";
    const paymentProvider: PaymentProvider =
      paymentMethod === "upi"
        ? "manual_upi"
        : paymentMethod === "cash"
        ? "cash"
        : "card_pos";

    const dateTag = placedDate
      .toISOString()
      .slice(0, 10)
      .replace(/-/g, "");
    const seq = String(i + 1).padStart(4, "0");

    const completedAt =
      status === "completed"
        ? new Date(placedDate.getTime() + (maxPrep + 12) * 60000).toISOString()
        : null;

    const orderRecord = {
      id: deterministicUuid("order", i + 1),
      order_number: `UZC-${dateTag}-${seq}`,
      order_type: orderType,
      status,
      customer_id: customer.id,
      customer_name: customer.full_name,
      customer_phone: customer.phone,
      table_id: table?.id ?? null,
      subtotal: paiseToRupees(subtotalPaise),
      discount_amount: paiseToRupees(discountPaise),
      coupon_code: couponCode,
      taxable_amount: paiseToRupees(taxablePaise),
      cgst_amount: paiseToRupees(cgstPaise),
      sgst_amount: paiseToRupees(sgstPaise),
      service_charge_amount: 0,
      delivery_fee_amount: paiseToRupees(deliveryPaise),
      grand_total: paiseToRupees(grandTotalPaise),
      payment_status: paymentStatus,
      payment_method: paymentMethod,
      payment_provider: paymentProvider,
      special_instructions:
        rng() < 0.2
          ? pick([
              "Less spicy please",
              "Extra mint chutney on the side",
              "No raw onion",
              "Make coffee extra strong",
            ])
          : null,
      estimated_prep_minutes: maxPrep,
      placed_at: placedDate.toISOString(),
      completed_at: completedAt,
      invoice_number: `INV-UZC-2026-${String(i + 1).padStart(6, "0")}`,
      items: orderItems,
    };

    orders.push(orderRecord);

    // Update customer aggregates & loyalty points for completed orders
    if (status === "completed") {
      customer.total_orders += 1;
      customer.total_spent = paiseToRupees(
        rupeesToPaise(customer.total_spent) + grandTotalPaise
      );
      if (
        !customer.last_order_at ||
        placedDate.toISOString() > customer.last_order_at
      ) {
        customer.last_order_at = placedDate.toISOString();
      }
      customer.loyalty_points += Math.floor(orderRecord.grand_total / 100) * 10;
    }
  }

  // Finalize customer segments & loyalty tiers
  for (const c of customers) {
    if (c.total_orders >= 6) c.segment = "vip";
    else if (c.total_orders >= 2) c.segment = "regular";
    else if (c.total_orders === 1 && c.last_order_at) {
      const ageDays =
        (referenceNow.getTime() - new Date(c.last_order_at).getTime()) /
        86400000;
      c.segment = ageDays > 30 ? "at_risk" : "new";
    } else {
      c.segment = "new";
    }

    if (c.loyalty_points >= 500) c.loyalty_tier = "platinum";
    else if (c.loyalty_points >= 250) c.loyalty_tier = "gold";
    else if (c.loyalty_points >= 100) c.loyalty_tier = "silver";
    else c.loyalty_tier = "bronze";
  }

  // 4. Customer Reviews (50) linked to completed orders
  const completedOrders = orders.filter((o) => o.status === "completed");
  const reviews = Array.from({ length: 50 }, (_, i) => {
    const order = completedOrders[(i * 5) % completedOrders.length];
    const firstItem = order.items[0];
    const isHigh = rng() < 0.84;
    const rating = isHigh ? (rng() < 0.65 ? 5 : 4) : 3;
    const comment = isHigh
      ? REVIEW_COMMENTS_POSITIVE[i % REVIEW_COMMENTS_POSITIVE.length]
      : REVIEW_COMMENTS_MIXED[i % REVIEW_COMMENTS_MIXED.length];

    return {
      id: deterministicUuid("review", i + 1),
      order_id: order.id,
      customer_id: order.customer_id,
      menu_item_slug: firstItem.menu_item_slug,
      reviewer_name: order.customer_name,
      rating,
      food_rating: Math.min(5, rating + (rng() < 0.3 ? 1 : 0)),
      service_rating: rating,
      comment,
      created_at: order.completed_at ?? order.placed_at,
    };
  });

  return {
    categories: DEMO_CATEGORIES,
    menuItems: DEMO_MENU_ITEMS,
    tables,
    coupons: DEMO_COUPONS,
    inventory: DEMO_INVENTORY,
    customers,
    orders,
    reviews,
  };
}
