import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { isServiceRoleConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { adjustLoyaltySchema } from "@/lib/validators/operations";
import { writeAuditLog } from "@/lib/audit/logger";

export async function POST(request: Request) {
  const guard = await requireStaffPermission("loyalty:adjust");
  if (!guard.ok) return guard.response;

  if (!isServiceRoleConfigured()) {
    return apiError("SERVICE_ROLE_MISSING", "Server service-role key is required.", 503);
  }

  const body = await request.json().catch(() => null);
  const parsed = adjustLoyaltySchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid loyalty adjustment.", 400, parsed.error.flatten());
  }

  const restaurantId = guard.tenant.restaurant.id;
  const admin = createSupabaseAdminClient();

  let { data: account } = await admin
    .from("loyalty_accounts")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .eq("customer_id", parsed.data.customer_id)
    .maybeSingle();

  if (!account) {
    const { data: created, error } = await admin
      .from("loyalty_accounts")
      .insert({
        restaurant_id: restaurantId,
        customer_id: parsed.data.customer_id,
        points_balance: 0,
        lifetime_earned: 0,
        lifetime_redeemed: 0,
        tier: "bronze",
        is_demo: false,
      })
      .select("*")
      .single();
    if (error || !created) {
      return apiError("ACCOUNT_CREATE_FAILED", error?.message ?? "Failed to initialize loyalty account.", 500);
    }
    account = created;
  }

  const nextBalance = Number(account.points_balance) + parsed.data.points;
  if (nextBalance < 0) {
    return apiError(
      "INSUFFICIENT_POINTS",
      `Cannot deduct ${Math.abs(parsed.data.points)} points from balance of ${account.points_balance}.`,
      400
    );
  }

  const nextLifetimeEarned =
    parsed.data.points > 0
      ? Number(account.lifetime_earned) + parsed.data.points
      : Number(account.lifetime_earned);
  const nextTier =
    nextLifetimeEarned >= 500
      ? "platinum"
      : nextLifetimeEarned >= 250
      ? "gold"
      : nextLifetimeEarned >= 100
      ? "silver"
      : "bronze";

  const { data: updated, error: updErr } = await admin
    .from("loyalty_accounts")
    .update({
      points_balance: nextBalance,
      lifetime_earned: nextLifetimeEarned,
      tier: nextTier,
    })
    .eq("id", account.id)
    .select("*")
    .single();

  if (updErr) return apiError("UPDATE_FAILED", updErr.message, 500);

  await admin.from("loyalty_transactions").insert({
    restaurant_id: restaurantId,
    loyalty_account_id: account.id,
    type: "adjust",
    points: parsed.data.points,
    balance_after: nextBalance,
    description: parsed.data.description,
    created_by_staff_id: guard.actor.staffId,
    is_demo: Boolean(account.is_demo),
  });

  await writeAuditLog({
    restaurantId,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "loyalty.adjusted",
    entityType: "loyalty_accounts",
    entityId: String(account.id),
    beforeState: { points_balance: account.points_balance },
    afterState: { points_balance: nextBalance, delta: parsed.data.points },
  });

  return apiOk(updated);
}
