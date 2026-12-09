import { apiError, apiOk } from "@/lib/utils";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { isServiceRoleConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const tenant = await getActiveTenant();
  if (!tenant.connected || !isServiceRoleConfigured()) {
    return apiError("DATABASE_NOT_CONFIGURED", "Supabase PostgreSQL is not connected yet.", 503);
  }

  const actor = await resolveActor(tenant.restaurant.id);
  if (!actor.customerId) {
    return apiError("UNAUTHORIZED", "Sign in as a customer to view loyalty points.", 401);
  }

  const admin = createSupabaseAdminClient();
  const { data: account } = await admin
    .from("loyalty_accounts")
    .select("*")
    .eq("restaurant_id", tenant.restaurant.id)
    .eq("customer_id", actor.customerId)
    .maybeSingle();

  if (!account) {
    return apiOk({ account: null, transactions: [] });
  }

  const { data: transactions } = await admin
    .from("loyalty_transactions")
    .select("id, type, points, balance_after, description, created_at")
    .eq("restaurant_id", tenant.restaurant.id)
    .eq("loyalty_account_id", account.id)
    .order("created_at", { ascending: false })
    .limit(40);

  return apiOk({
    account,
    transactions: transactions ?? [],
    pointValueInr: tenant.settings.loyalty_point_value_inr,
  });
}
