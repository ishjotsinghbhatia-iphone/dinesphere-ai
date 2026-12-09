import { apiError, apiOk } from "@/lib/utils";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { isServiceRoleConfigured } from "@/lib/env";
import { pricingPreviewSchema } from "@/lib/validators/order";
import { loadAndCalculateOrderPricing } from "@/lib/orders/pricing-loader";

export async function POST(request: Request) {
  const tenant = await getActiveTenant();
  if (!tenant.connected || !isServiceRoleConfigured()) {
    return apiError(
      "DATABASE_NOT_CONFIGURED",
      "Supabase PostgreSQL and service-role credentials are required for server-side pricing.",
      503
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = pricingPreviewSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Invalid cart pricing request.",
      400,
      parsed.error.flatten()
    );
  }

  const actor = await resolveActor(tenant.restaurant.id);

  try {
    const breakdown = await loadAndCalculateOrderPricing({
      restaurantId: tenant.restaurant.id,
      settings: tenant.settings,
      orderType: parsed.data.order_type,
      items: parsed.data.items,
      couponCode: parsed.data.coupon_code,
      customerId: actor.customerId,
      redeemPoints: parsed.data.redeem_points,
    });

    return apiOk(breakdown);
  } catch (err) {
    return apiError(
      "PRICING_ERROR",
      err instanceof Error ? err.message : "Could not calculate order pricing.",
      400
    );
  }
}
