import { apiError, apiOk } from "@/lib/utils";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { isServiceRoleConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { couponValidateSchema } from "@/lib/validators/order";
import {
  validateCouponAgainstRules,
  type CouponRule,
} from "@/lib/billing/calculator";
import { paiseToRupees } from "@/lib/billing/money";

export async function POST(request: Request) {
  const tenant = await getActiveTenant();
  if (!tenant.connected || !isServiceRoleConfigured()) {
    return apiError(
      "DATABASE_NOT_CONFIGURED",
      "Supabase PostgreSQL is not connected yet.",
      503
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = couponValidateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Provide a valid coupon code, order type, and subtotal.",
      400,
      parsed.error.flatten()
    );
  }

  const code = parsed.data.code.toUpperCase();
  const admin = createSupabaseAdminClient();
  const { data: row } = await admin
    .from("coupons")
    .select("*")
    .eq("restaurant_id", tenant.restaurant.id)
    .eq("code", code)
    .maybeSingle();

  if (!row) {
    return apiError("COUPON_NOT_FOUND", `Coupon '${code}' does not exist.`, 404);
  }

  const actor = await resolveActor(tenant.restaurant.id);
  let customerUses = 0;
  if (actor.customerId) {
    const { count } = await admin
      .from("coupon_redemptions")
      .select("id", { count: "exact", head: true })
      .eq("restaurant_id", tenant.restaurant.id)
      .eq("coupon_id", row.id)
      .eq("customer_id", actor.customerId);
    customerUses = count ?? 0;
  }

  const rule: CouponRule = {
    id: String(row.id),
    code: String(row.code),
    discount_type: row.discount_type as "percentage" | "flat",
    discount_value: Number(row.discount_value),
    max_discount_amount:
      row.max_discount_amount !== null ? Number(row.max_discount_amount) : null,
    min_order_amount: Number(row.min_order_amount ?? 0),
    applicable_order_types: (row.applicable_order_types as string[]) ?? [],
    usage_limit: row.usage_limit !== null ? Number(row.usage_limit) : null,
    times_used: Number(row.times_used ?? 0),
    per_customer_limit: Number(row.per_customer_limit ?? 1),
    valid_from: (row.valid_from as string | null) ?? null,
    valid_until: (row.valid_until as string | null) ?? null,
    is_active: Boolean(row.is_active),
  };

  const check = validateCouponAgainstRules(
    rule,
    parsed.data.order_type,
    parsed.data.subtotal,
    customerUses
  );

  if (!check.valid) {
    return apiError("COUPON_INELIGIBLE", check.reason, 400);
  }

  return apiOk({
    code: rule.code,
    title: String(row.title),
    discount_amount: paiseToRupees(check.discountPaise),
  });
}
