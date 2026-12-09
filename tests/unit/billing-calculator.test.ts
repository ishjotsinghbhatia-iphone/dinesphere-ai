import { describe, it, expect } from "vitest";
import {
  calculateAuthoritativeOrderPricing,
  validateCouponAgainstRules,
  type CouponRule,
  type PricedCatalogItem,
} from "@/lib/billing/calculator";
import { createOrderSchema } from "@/lib/validators/order";
import type { RestaurantSettings } from "@/types/domain";

const SETTINGS: RestaurantSettings = {
  restaurant_id: "r1",
  tax_enabled: true,
  cgst_percent: 2.5,
  sgst_percent: 2.5,
  service_charge_enabled: false,
  service_charge_percent: 5,
  dine_in_enabled: true,
  takeaway_enabled: true,
  delivery_enabled: true,
  delivery_fee: 40,
  free_delivery_threshold: 499,
  loyalty_enabled: true,
  loyalty_points_per_100_inr: 10,
  loyalty_point_value_inr: 0.5,
  loyalty_max_redeem_percent: 20,
  invoice_prefix: "UZC",
  demo_mode_enabled: true,
  ai_assistant_enabled: true,
  whatsapp_notifications_enabled: false,
};

const CATALOG = new Map<string, PricedCatalogItem>([
  [
    "item-wrap",
    {
      id: "item-wrap",
      name: "Peri Peri Paneer Wrap",
      base_price: 219,
      prep_time_minutes: 12,
      is_available: true,
      variants: [
        { id: "v-reg", name: "Regular", price_delta: 0, is_available: true },
        { id: "v-jumbo", name: "Jumbo", price_delta: 70, is_available: true },
      ],
      addons: [
        { id: "a-dip", name: "Chipotle Dip", price: 35, is_available: true },
      ],
    },
  ],
  [
    "item-soldout",
    {
      id: "item-soldout",
      name: "Sold Out Dish",
      base_price: 150,
      prep_time_minutes: 10,
      is_available: false,
      variants: [],
      addons: [],
    },
  ],
]);

describe("Authoritative Server-Side Order Pricing Engine", () => {
  it("computes variants, add-ons, percentage coupon with cap, GST, and delivery fee accurately", () => {
    const coupon: CouponRule = {
      id: "c1",
      code: "WELCOME15",
      discount_type: "percentage",
      discount_value: 15,
      max_discount_amount: 100,
      min_order_amount: 249,
      applicable_order_types: ["dine_in", "takeaway", "delivery"],
      usage_limit: 500,
      times_used: 10,
      per_customer_limit: 1,
      valid_from: null,
      valid_until: "2030-01-01T00:00:00.000Z",
      is_active: true,
    };

    // Unit: 219 + 70 (Jumbo) + 35 (Dip) = ₹324 × 1 = ₹324.00
    // Coupon 15% of 324 = ₹48.60 -> taxable = ₹275.40
    // CGST 2.5% = ₹6.89, SGST 2.5% = ₹6.89
    // Delivery fee (below ₹499) = ₹40.00
    // Grand Total = 275.40 + 6.89 + 6.89 + 40.00 = ₹329.18
    const result = calculateAuthoritativeOrderPricing({
      requestedLines: [
        {
          menu_item_id: "item-wrap",
          variant_id: "v-jumbo",
          addon_ids: ["a-dip"],
          quantity: 1,
        },
      ],
      catalogById: CATALOG,
      settings: SETTINGS,
      orderType: "delivery",
      coupon,
    });

    expect(result.subtotal).toBe(324);
    expect(result.discount_amount).toBe(48.6);
    expect(result.taxable_amount).toBe(275.4);
    expect(result.cgst_amount).toBe(6.89);
    expect(result.sgst_amount).toBe(6.89);
    expect(result.delivery_fee_amount).toBe(40);
    expect(result.grand_total).toBe(329.18);
    expect(result.loyalty_points_earned).toBe(30);
  });

  it("waives delivery fee above free_delivery_threshold and applies dine-in service charge when enabled", () => {
    const freeDelivery = calculateAuthoritativeOrderPricing({
      requestedLines: [{ menu_item_id: "item-wrap", quantity: 3 }], // ₹657
      catalogById: CATALOG,
      settings: SETTINGS,
      orderType: "delivery",
    });
    expect(freeDelivery.delivery_fee_amount).toBe(0);

    const dineInWithService = calculateAuthoritativeOrderPricing({
      requestedLines: [{ menu_item_id: "item-wrap", quantity: 1 }], // ₹219
      catalogById: CATALOG,
      settings: { ...SETTINGS, service_charge_enabled: true, service_charge_percent: 5 },
      orderType: "dine_in",
    });
    expect(dineInWithService.service_charge_amount).toBe(10.95);
  });

  it("caps loyalty point redemption strictly to loyalty_max_redeem_percent", () => {
    // Subtotal ₹219, max redeem 20% = ₹43.80 -> at ₹0.50/pt => max 87 points (₹43.50)
    const res = calculateAuthoritativeOrderPricing({
      requestedLines: [{ menu_item_id: "item-wrap", quantity: 1 }],
      catalogById: CATALOG,
      settings: SETTINGS,
      orderType: "takeaway",
      availableLoyaltyPoints: 500,
      requestedRedeemPoints: 300,
    });

    expect(res.loyalty_points_redeemed).toBe(87);
    expect(res.loyalty_discount_amount).toBe(43.5);
  });

  it("rejects unavailable/sold-out menu items", () => {
    expect(() =>
      calculateAuthoritativeOrderPricing({
        requestedLines: [{ menu_item_id: "item-soldout", quantity: 1 }],
        catalogById: CATALOG,
        settings: SETTINGS,
        orderType: "takeaway",
      })
    ).toThrow(/sold out/i);
  });

  it("enforces coupon min order, order type, and expiry constraints", () => {
    const coupon: CouponRule = {
      id: "c2",
      code: "CHAI50",
      discount_type: "flat",
      discount_value: 50,
      max_discount_amount: null,
      min_order_amount: 299,
      applicable_order_types: ["dine_in"],
      usage_limit: 100,
      times_used: 5,
      per_customer_limit: 1,
      valid_from: null,
      valid_until: "2020-01-01T00:00:00.000Z",
      is_active: true,
    };

    const expired = validateCouponAgainstRules(coupon, "dine_in", 400);
    expect(expired.valid).toBe(false);

    const wrongType = validateCouponAgainstRules(
      { ...coupon, valid_until: "2030-01-01T00:00:00.000Z" },
      "delivery",
      400
    );
    expect(wrongType.valid).toBe(false);

    const belowMin = validateCouponAgainstRules(
      { ...coupon, valid_until: "2030-01-01T00:00:00.000Z" },
      "dine_in",
      200
    );
    expect(belowMin.valid).toBe(false);
  });

  it("requires valid delivery address for delivery checkout orders", () => {
    const missingAddr = createOrderSchema.safeParse({
      order_type: "delivery",
      customer_name: "Priya Nair",
      items: [
        {
          menu_item_id: "00000000-0000-4000-8000-000000000001",
          quantity: 1,
        },
      ],
      idempotency_key: "idem-12345678",
    });
    expect(missingAddr.success).toBe(false);

    const validTakeaway = createOrderSchema.safeParse({
      order_type: "takeaway",
      customer_name: "Priya Nair",
      items: [
        {
          menu_item_id: "00000000-0000-4000-8000-000000000001",
          quantity: 2,
        },
      ],
      idempotency_key: "idem-12345678",
    });
    expect(validTakeaway.success).toBe(true);
  });
});
