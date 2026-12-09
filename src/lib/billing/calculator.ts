import {
  multiplyPaise,
  paiseToRupees,
  percentOfPaise,
  rupeesToPaise,
} from "@/lib/billing/money";
import type { OrderType, RestaurantSettings } from "@/types/domain";

export interface PricedCatalogItem {
  id: string;
  name: string;
  base_price: number;
  prep_time_minutes: number;
  is_available: boolean;
  variants: Array<{
    id: string;
    name: string;
    price_delta: number;
    is_available: boolean;
  }>;
  addons: Array<{
    id: string;
    name: string;
    price: number;
    is_available: boolean;
  }>;
}

export interface CouponRule {
  id: string;
  code: string;
  discount_type: "percentage" | "flat";
  discount_value: number;
  max_discount_amount: number | null;
  min_order_amount: number;
  applicable_order_types: string[];
  usage_limit: number | null;
  times_used: number;
  per_customer_limit: number;
  valid_from: string | null;
  valid_until: string | null;
  is_active: boolean;
}

export interface PricedOrderLine {
  menu_item_id: string;
  item_name: string;
  variant_name: string | null;
  addons_snapshot: Array<{ id: string; name: string; price: number }>;
  customisation_notes: string | null;
  quantity: number;
  unit_price: number;
  line_total: number;
  prep_time_minutes: number;
}

export interface OrderPricingBreakdown {
  lines: PricedOrderLine[];
  subtotal: number;
  discount_amount: number;
  coupon_id: string | null;
  coupon_code: string | null;
  loyalty_points_redeemed: number;
  loyalty_discount_amount: number;
  taxable_amount: number;
  cgst_percent: number;
  cgst_amount: number;
  sgst_percent: number;
  sgst_amount: number;
  service_charge_amount: number;
  delivery_fee_amount: number;
  grand_total: number;
  loyalty_points_earned: number;
  estimated_prep_minutes: number;
}

export function validateCouponAgainstRules(
  coupon: CouponRule,
  orderType: OrderType,
  subtotalRupees: number,
  customerUsageCount = 0,
  now = new Date()
): { valid: true; discountPaise: number } | { valid: false; reason: string } {
  if (!coupon.is_active) {
    return { valid: false, reason: "This coupon is no longer active." };
  }
  if (coupon.valid_from && now < new Date(coupon.valid_from)) {
    return { valid: false, reason: "This coupon is not active yet." };
  }
  if (coupon.valid_until && now > new Date(coupon.valid_until)) {
    return { valid: false, reason: "This coupon has expired." };
  }
  if (
    coupon.usage_limit !== null &&
    coupon.times_used >= coupon.usage_limit
  ) {
    return { valid: false, reason: "This coupon has reached its redemption limit." };
  }
  if (customerUsageCount >= coupon.per_customer_limit) {
    return {
      valid: false,
      reason: "You have already used this coupon the maximum number of times.",
    };
  }
  if (
    coupon.applicable_order_types.length > 0 &&
    !coupon.applicable_order_types.includes(orderType)
  ) {
    return {
      valid: false,
      reason: `Coupon ${coupon.code} is not valid for ${orderType.replace("_", " ")} orders.`,
    };
  }

  const subtotalPaise = rupeesToPaise(subtotalRupees);
  const minPaise = rupeesToPaise(coupon.min_order_amount);
  if (subtotalPaise < minPaise) {
    return {
      valid: false,
      reason: `Minimum order value of ₹${coupon.min_order_amount} is required for ${coupon.code}.`,
    };
  }

  let discountPaise = 0;
  if (coupon.discount_type === "flat") {
    discountPaise = Math.min(subtotalPaise, rupeesToPaise(coupon.discount_value));
  } else {
    const pctOff = percentOfPaise(subtotalPaise, coupon.discount_value);
    const cap =
      coupon.max_discount_amount !== null
        ? rupeesToPaise(coupon.max_discount_amount)
        : pctOff;
    discountPaise = Math.min(subtotalPaise, pctOff, cap);
  }

  return { valid: true, discountPaise };
}

/**
 * Authoritative server-side order pricing engine using integer paise arithmetic.
 * Never trusts totals, prices, or discounts submitted by the browser.
 */
export function calculateAuthoritativeOrderPricing(params: {
  requestedLines: Array<{
    menu_item_id: string;
    variant_id?: string | null;
    addon_ids?: string[];
    quantity: number;
    customisation_notes?: string | null;
  }>;
  catalogById: Map<string, PricedCatalogItem>;
  settings: RestaurantSettings;
  orderType: OrderType;
  coupon?: CouponRule | null;
  customerCouponUsageCount?: number;
  availableLoyaltyPoints?: number;
  requestedRedeemPoints?: number;
  now?: Date;
}): OrderPricingBreakdown {
  const {
    requestedLines,
    catalogById,
    settings,
    orderType,
    coupon = null,
    customerCouponUsageCount = 0,
    availableLoyaltyPoints = 0,
    requestedRedeemPoints = 0,
    now = new Date(),
  } = params;

  if (requestedLines.length === 0) {
    throw new Error("Order must contain at least one item.");
  }

  let subtotalPaise = 0;
  let maxPrep = 10;
  const pricedLines: PricedOrderLine[] = [];

  for (const req of requestedLines) {
    const item = catalogById.get(req.menu_item_id);
    if (!item) {
      throw new Error(`Menu item '${req.menu_item_id}' does not exist.`);
    }
    if (!item.is_available) {
      throw new Error(`'${item.name}' is currently sold out.`);
    }

    let unitPaise = rupeesToPaise(item.base_price);
    let variantName: string | null = null;

    if (req.variant_id) {
      const variant = item.variants.find((v) => v.id === req.variant_id);
      if (!variant || !variant.is_available) {
        throw new Error(`Selected variant for '${item.name}' is unavailable.`);
      }
      unitPaise += rupeesToPaise(variant.price_delta);
      variantName = variant.name;
    }

    const addonsSnapshot: Array<{ id: string; name: string; price: number }> = [];
    const uniqueAddonIds = Array.from(new Set(req.addon_ids ?? []));
    for (const addonId of uniqueAddonIds) {
      const addon = item.addons.find((a) => a.id === addonId);
      if (!addon || !addon.is_available) {
        throw new Error(`Selected add-on for '${item.name}' is unavailable.`);
      }
      unitPaise += rupeesToPaise(addon.price);
      addonsSnapshot.push({
        id: addon.id,
        name: addon.name,
        price: addon.price,
      });
    }

    const linePaise = multiplyPaise(unitPaise, req.quantity);
    subtotalPaise += linePaise;
    if (item.prep_time_minutes > maxPrep) {
      maxPrep = item.prep_time_minutes;
    }

    pricedLines.push({
      menu_item_id: item.id,
      item_name: item.name,
      variant_name: variantName,
      addons_snapshot: addonsSnapshot,
      customisation_notes: req.customisation_notes?.trim() || null,
      quantity: req.quantity,
      unit_price: paiseToRupees(unitPaise),
      line_total: paiseToRupees(linePaise),
      prep_time_minutes: item.prep_time_minutes,
    });
  }

  // Coupon validation
  let discountPaise = 0;
  let appliedCouponId: string | null = null;
  let appliedCouponCode: string | null = null;

  if (coupon) {
    const check = validateCouponAgainstRules(
      coupon,
      orderType,
      paiseToRupees(subtotalPaise),
      customerCouponUsageCount,
      now
    );
    if (!check.valid) {
      throw new Error(check.reason);
    }
    discountPaise = check.discountPaise;
    appliedCouponId = coupon.id;
    appliedCouponCode = coupon.code;
  }

  // Loyalty point redemption (bounded by balance & max redeem percent)
  let loyaltyPointsRedeemed = 0;
  let loyaltyDiscountPaise = 0;
  const afterCouponPaise = Math.max(0, subtotalPaise - discountPaise);

  if (
    settings.loyalty_enabled &&
    requestedRedeemPoints > 0 &&
    availableLoyaltyPoints > 0 &&
    settings.loyalty_point_value_inr > 0
  ) {
    const maxRedeemPaise = percentOfPaise(
      afterCouponPaise,
      settings.loyalty_max_redeem_percent
    );
    const pointValuePaise = rupeesToPaise(settings.loyalty_point_value_inr);
    const maxPointsByCap = Math.floor(maxRedeemPaise / pointValuePaise);
    loyaltyPointsRedeemed = Math.min(
      requestedRedeemPoints,
      availableLoyaltyPoints,
      maxPointsByCap
    );
    loyaltyDiscountPaise = loyaltyPointsRedeemed * pointValuePaise;
  }

  const taxablePaise = Math.max(0, afterCouponPaise - loyaltyDiscountPaise);

  // Taxes (CGST + SGST)
  const cgstPercent = settings.tax_enabled ? settings.cgst_percent : 0;
  const sgstPercent = settings.tax_enabled ? settings.sgst_percent : 0;
  const cgstPaise = settings.tax_enabled
    ? percentOfPaise(taxablePaise, cgstPercent)
    : 0;
  const sgstPaise = settings.tax_enabled
    ? percentOfPaise(taxablePaise, sgstPercent)
    : 0;

  // Service charge (applies to dine-in when enabled)
  const serviceChargePaise =
    orderType === "dine_in" && settings.service_charge_enabled
      ? percentOfPaise(taxablePaise, settings.service_charge_percent)
      : 0;

  // Delivery fee (free above configured threshold)
  const deliveryFeePaise =
    orderType === "delivery" &&
    taxablePaise < rupeesToPaise(settings.free_delivery_threshold)
      ? rupeesToPaise(settings.delivery_fee)
      : 0;

  const grandTotalPaise =
    taxablePaise + cgstPaise + sgstPaise + serviceChargePaise + deliveryFeePaise;

  const loyaltyPointsEarned = settings.loyalty_enabled
    ? Math.floor(paiseToRupees(grandTotalPaise) / 100) *
      settings.loyalty_points_per_100_inr
    : 0;

  return {
    lines: pricedLines,
    subtotal: paiseToRupees(subtotalPaise),
    discount_amount: paiseToRupees(discountPaise),
    coupon_id: appliedCouponId,
    coupon_code: appliedCouponCode,
    loyalty_points_redeemed: loyaltyPointsRedeemed,
    loyalty_discount_amount: paiseToRupees(loyaltyDiscountPaise),
    taxable_amount: paiseToRupees(taxablePaise),
    cgst_percent: cgstPercent,
    cgst_amount: paiseToRupees(cgstPaise),
    sgst_percent: sgstPercent,
    sgst_amount: paiseToRupees(sgstPaise),
    service_charge_amount: paiseToRupees(serviceChargePaise),
    delivery_fee_amount: paiseToRupees(deliveryFeePaise),
    grand_total: paiseToRupees(grandTotalPaise),
    loyalty_points_earned: loyaltyPointsEarned,
    estimated_prep_minutes: Math.min(60, maxPrep + Math.floor(requestedLines.length * 2)),
  };
}
