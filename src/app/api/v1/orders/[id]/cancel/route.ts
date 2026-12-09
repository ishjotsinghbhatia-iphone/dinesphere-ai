import { apiError, apiOk } from "@/lib/utils";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { isServiceRoleConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { customerCancelOrderSchema } from "@/lib/kds/helpers";

/**
 * Allows the owning customer / guest / active table session to cancel an order
 * ONLY while its status is still `pending` (before kitchen acceptance).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const tenant = await getActiveTenant();
  if (!tenant.connected || !isServiceRoleConfigured()) {
    return apiError(
      "DATABASE_NOT_CONFIGURED",
      "Supabase PostgreSQL is not connected yet.",
      503
    );
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  const parsed = customerCancelOrderSchema.safeParse(body);
  const reason =
    (parsed.success ? parsed.data.reason : undefined) ||
    "Cancelled by customer before confirmation";

  const actor = await resolveActor(tenant.restaurant.id);
  const admin = createSupabaseAdminClient();

  const { data: order } = await admin
    .from("orders")
    .select("*")
    .eq("restaurant_id", tenant.restaurant.id)
    .eq("id", id)
    .maybeSingle();

  if (!order) {
    return apiError("ORDER_NOT_FOUND", "Order not found.", 404);
  }

  const isOwner =
    (Boolean(actor.customerId) && order.customer_id === actor.customerId) ||
    (Boolean(actor.guestSessionHash) &&
      order.guest_session_hash === actor.guestSessionHash) ||
    (Boolean(actor.tableSessionId) &&
      order.table_session_id === actor.tableSessionId);

  if (!isOwner) {
    return apiError(
      "FORBIDDEN",
      "You do not have permission to cancel this order.",
      403
    );
  }

  if (order.status !== "pending") {
    return apiError(
      "CANCELLATION_WINDOW_CLOSED",
      "This order has already been accepted by our kitchen and cannot be self-cancelled. Please contact our staff.",
      400
    );
  }

  const nowIso = new Date().toISOString();
  const { data: updated, error } = await admin
    .from("orders")
    .update({
      status: "cancelled",
      cancelled_at: nowIso,
      cancellation_reason: reason,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error || !updated) {
    return apiError("CANCEL_FAILED", error?.message ?? "Failed to cancel order.", 500);
  }

  await admin.from("order_status_history").insert({
    restaurant_id: tenant.restaurant.id,
    order_id: id,
    from_status: "pending",
    to_status: "cancelled",
    note: reason,
    is_demo: Boolean(order.is_demo),
  });

  return apiOk(updated);
}
