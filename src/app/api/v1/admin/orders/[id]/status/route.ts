import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { canRoleTransitionOrder } from "@/lib/auth/rbac";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/env";
import { updateOrderStatusSchema } from "@/lib/validators/order";
import { writeAuditLog } from "@/lib/audit/logger";
import type { OrderStatus } from "@/types/domain";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireStaffPermission([
    "orders:accept",
    "orders:prepare",
    "orders:serve",
    "orders:cancel",
  ]);
  if (!guard.ok) return guard.response;

  if (!isServiceRoleConfigured()) {
    return apiError("SERVICE_ROLE_MISSING", "Server service-role key is required.", 503);
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateOrderStatusSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Invalid order status payload.",
      400,
      parsed.error.flatten()
    );
  }

  const restaurantId = guard.tenant.restaurant.id;
  const admin = createSupabaseAdminClient();

  const { data: order, error: fetchErr } = await admin
    .from("orders")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .eq("id", id)
    .maybeSingle();

  if (fetchErr || !order) {
    return apiError("ORDER_NOT_FOUND", "Order not found.", 404);
  }

  const currentStatus = order.status as OrderStatus;
  const nextStatus = parsed.data.status;

  if (!canRoleTransitionOrder(guard.actor.role, currentStatus, nextStatus)) {
    return apiError(
      "INVALID_TRANSITION",
      `Role '${guard.actor.role}' cannot move an order from '${currentStatus}' to '${nextStatus}'.`,
      400
    );
  }

  const nowIso = new Date().toISOString();
  const updates: Record<string, unknown> = { status: nextStatus };

  if (nextStatus === "accepted") updates.accepted_at = nowIso;
  if (nextStatus === "ready") updates.ready_at = nowIso;
  if (nextStatus === "completed") updates.completed_at = nowIso;
  if (nextStatus === "cancelled") {
    updates.cancelled_at = nowIso;
    updates.cancellation_reason =
      parsed.data.cancellation_reason || parsed.data.note || "Cancelled by staff";
  }

  const { data: updated, error: updateErr } = await admin
    .from("orders")
    .update(updates)
    .eq("restaurant_id", restaurantId)
    .eq("id", id)
    .select("*")
    .single();

  if (updateErr || !updated) {
    return apiError(
      "UPDATE_FAILED",
      updateErr?.message ?? "Failed to update order status.",
      500
    );
  }

  // Sync item KDS status when order progresses
  if (
    nextStatus === "preparing" ||
    nextStatus === "ready" ||
    nextStatus === "served" ||
    nextStatus === "completed"
  ) {
    const kdsState = nextStatus === "completed" ? "served" : nextStatus;
    await admin
      .from("order_items")
      .update({ kds_status: kdsState })
      .eq("order_id", id);
  }

  // Record timeline entry
  await admin.from("order_status_history").insert({
    restaurant_id: restaurantId,
    order_id: id,
    from_status: currentStatus,
    to_status: nextStatus,
    changed_by_staff_id: guard.actor.staffId,
    note: parsed.data.note || parsed.data.cancellation_reason || null,
    is_demo: Boolean(order.is_demo),
  });

  // Credit earned loyalty points when order completes (authenticated customers only)
  if (
    nextStatus === "completed" &&
    order.customer_id &&
    Number(order.loyalty_points_earned ?? 0) > 0
  ) {
    const earned = Number(order.loyalty_points_earned);
    const { data: acc } = await admin
      .from("loyalty_accounts")
      .select("id, points_balance, lifetime_earned")
      .eq("restaurant_id", restaurantId)
      .eq("customer_id", order.customer_id)
      .maybeSingle();

    if (acc) {
      const nextBalance = Number(acc.points_balance) + earned;
      const nextLifetime = Number(acc.lifetime_earned) + earned;
      const nextTier =
        nextLifetime >= 500
          ? "platinum"
          : nextLifetime >= 250
          ? "gold"
          : nextLifetime >= 100
          ? "silver"
          : "bronze";

      await admin
        .from("loyalty_accounts")
        .update({
          points_balance: nextBalance,
          lifetime_earned: nextLifetime,
          tier: nextTier,
        })
        .eq("id", acc.id);

      await admin.from("loyalty_transactions").insert({
        restaurant_id: restaurantId,
        loyalty_account_id: acc.id,
        order_id: id,
        type: "earn",
        points: earned,
        balance_after: nextBalance,
        description: `Earned on order ${order.order_number}`,
        created_by_staff_id: guard.actor.staffId,
        is_demo: Boolean(order.is_demo),
      });
    }
  }

  await writeAuditLog({
    restaurantId,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "order.status_updated",
    entityType: "orders",
    entityId: id,
    beforeState: { status: currentStatus },
    afterState: { status: nextStatus, note: parsed.data.note ?? null },
  });

  return apiOk(updated);
}
