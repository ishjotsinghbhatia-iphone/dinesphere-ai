import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  calculateAuthoritativeOrderPricing,
  type CouponRule,
  type OrderPricingBreakdown,
  type PricedCatalogItem,
} from "@/lib/billing/calculator";
import type { OrderType, RestaurantSettings } from "@/types/domain";
import type { CartLineInput } from "@/lib/validators/order";

export async function loadAndCalculateOrderPricing(params: {
  restaurantId: string;
  settings: RestaurantSettings;
  orderType: OrderType;
  items: CartLineInput[];
  couponCode?: string | null;
  customerId?: string | null;
  redeemPoints?: number;
}): Promise<OrderPricingBreakdown> {
  const admin = createSupabaseAdminClient();
  const itemIds = Array.from(new Set(params.items.map((i) => i.menu_item_id)));

  const { data: rows, error } = await admin
    .from("menu_items")
    .select(
      `
      id, name, base_price, prep_time_minutes, is_available,
      menu_item_variants ( id, name, price_delta, is_available ),
      menu_item_addons ( id, name, price, is_available )
    `
    )
    .eq("restaurant_id", params.restaurantId)
    .in("id", itemIds);

  if (error) {
    throw new Error(`Failed to load menu pricing: ${error.message}`);
  }

  const catalogById = new Map<string, PricedCatalogItem>();
  for (const row of rows ?? []) {
    catalogById.set(String(row.id), {
      id: String(row.id),
      name: String(row.name),
      base_price: Number(row.base_price),
      prep_time_minutes: Number(row.prep_time_minutes ?? 15),
      is_available: Boolean(row.is_available),
      variants: (
        (row.menu_item_variants as Record<string, unknown>[] | null) ?? []
      ).map((v) => ({
        id: String(v.id),
        name: String(v.name),
        price_delta: Number(v.price_delta ?? 0),
        is_available: Boolean(v.is_available),
      })),
      addons: (
        (row.menu_item_addons as Record<string, unknown>[] | null) ?? []
      ).map((a) => ({
        id: String(a.id),
        name: String(a.name),
        price: Number(a.price ?? 0),
        is_available: Boolean(a.is_available),
      })),
    });
  }

  let coupon: CouponRule | null = null;
  let customerCouponUsageCount = 0;

  if (params.couponCode && params.couponCode.trim()) {
    const normalizedCode = params.couponCode.trim().toUpperCase();
    const { data: cRow } = await admin
      .from("coupons")
      .select("*")
      .eq("restaurant_id", params.restaurantId)
      .eq("code", normalizedCode)
      .maybeSingle();

    if (!cRow) {
      throw new Error(`Coupon code '${normalizedCode}' was not found.`);
    }

    coupon = {
      id: String(cRow.id),
      code: String(cRow.code),
      discount_type: cRow.discount_type as "percentage" | "flat",
      discount_value: Number(cRow.discount_value),
      max_discount_amount:
        cRow.max_discount_amount !== null
          ? Number(cRow.max_discount_amount)
          : null,
      min_order_amount: Number(cRow.min_order_amount ?? 0),
      applicable_order_types: (cRow.applicable_order_types as string[]) ?? [],
      usage_limit: cRow.usage_limit !== null ? Number(cRow.usage_limit) : null,
      times_used: Number(cRow.times_used ?? 0),
      per_customer_limit: Number(cRow.per_customer_limit ?? 1),
      valid_from: (cRow.valid_from as string | null) ?? null,
      valid_until: (cRow.valid_until as string | null) ?? null,
      is_active: Boolean(cRow.is_active),
    };

    if (params.customerId) {
      const { count } = await admin
        .from("coupon_redemptions")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", params.restaurantId)
        .eq("coupon_id", coupon.id)
        .eq("customer_id", params.customerId);
      customerCouponUsageCount = count ?? 0;
    }
  }

  let availableLoyaltyPoints = 0;
  if (params.customerId && (params.redeemPoints ?? 0) > 0) {
    const { data: acc } = await admin
      .from("loyalty_accounts")
      .select("points_balance")
      .eq("restaurant_id", params.restaurantId)
      .eq("customer_id", params.customerId)
      .maybeSingle();
    availableLoyaltyPoints = Number(acc?.points_balance ?? 0);
  }

  return calculateAuthoritativeOrderPricing({
    requestedLines: params.items,
    catalogById,
    settings: params.settings,
    orderType: params.orderType,
    coupon,
    customerCouponUsageCount,
    availableLoyaltyPoints,
    requestedRedeemPoints: params.redeemPoints ?? 0,
  });
}
