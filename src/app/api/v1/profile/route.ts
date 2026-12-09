import { apiError, apiOk } from "@/lib/utils";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { isServiceRoleConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { customerProfileUpdateSchema } from "@/lib/validators/operations";

export async function GET() {
  const tenant = await getActiveTenant();
  if (!tenant.connected || !isServiceRoleConfigured()) {
    return apiError("DATABASE_NOT_CONFIGURED", "Supabase PostgreSQL is not connected yet.", 503);
  }

  const actor = await resolveActor(tenant.restaurant.id);
  if (!actor.authUserId) {
    return apiError("UNAUTHORIZED", "Please sign in to view your customer profile.", 401);
  }

  const admin = createSupabaseAdminClient();
  let { data: customer } = await admin
    .from("customers")
    .select("*, loyalty_accounts ( id, points_balance, lifetime_earned, lifetime_redeemed, tier )")
    .eq("restaurant_id", tenant.restaurant.id)
    .eq("auth_user_id", actor.authUserId)
    .maybeSingle();

  if (!customer) {
    const { data: created } = await admin
      .from("customers")
      .insert({
        restaurant_id: tenant.restaurant.id,
        auth_user_id: actor.authUserId,
        full_name: actor.fullName ?? actor.email?.split("@")[0] ?? "Guest",
        email: actor.email,
        is_demo: false,
      })
      .select("*")
      .single();

    if (created) {
      await admin.from("loyalty_accounts").insert({
        restaurant_id: tenant.restaurant.id,
        customer_id: created.id,
        points_balance: 0,
        tier: "bronze",
        is_demo: false,
      });
      customer = { ...created, loyalty_accounts: [{ points_balance: 0, lifetime_earned: 0, lifetime_redeemed: 0, tier: "bronze" }] };
    }
  }

  return apiOk(customer);
}

export async function PATCH(request: Request) {
  const tenant = await getActiveTenant();
  if (!tenant.connected || !isServiceRoleConfigured()) {
    return apiError("DATABASE_NOT_CONFIGURED", "Supabase PostgreSQL is not connected yet.", 503);
  }

  const actor = await resolveActor(tenant.restaurant.id);
  if (!actor.authUserId) {
    return apiError("UNAUTHORIZED", "Sign in required.", 401);
  }

  const body = await request.json().catch(() => null);
  const parsed = customerProfileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid profile fields.", 400, parsed.error.flatten());
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("customers")
    .update(parsed.data)
    .eq("restaurant_id", tenant.restaurant.id)
    .eq("auth_user_id", actor.authUserId)
    .select("*")
    .single();

  if (error) return apiError("UPDATE_FAILED", error.message, 500);
  return apiOk(data);
}
