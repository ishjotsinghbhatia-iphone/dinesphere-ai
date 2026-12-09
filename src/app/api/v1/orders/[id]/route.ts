import { apiError, apiOk } from "@/lib/utils";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { isStaffRole } from "@/lib/auth/rbac";
import { isServiceRoleConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(
  _request: Request,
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
  const actor = await resolveActor(tenant.restaurant.id);
  const admin = createSupabaseAdminClient();

  const { data: order, error } = await admin
    .from("orders")
    .select(
      `
      *,
      dining_tables ( id, table_number, label, zone ),
      order_items ( * ),
      order_status_history ( id, from_status, to_status, note, created_at ),
      invoices ( id, invoice_number, payment_status, payment_method_summary, issued_at )
    `
    )
    .eq("restaurant_id", tenant.restaurant.id)
    .eq("id", id)
    .maybeSingle();

  if (error || !order) {
    return apiError("ORDER_NOT_FOUND", "Order not found.", 404);
  }

  // Strict ownership check (prevents cross-table / cross-customer IDOR)
  const isAuthorizedStaff = isStaffRole(actor.role);
  const isOwnerCustomer =
    Boolean(actor.customerId) && order.customer_id === actor.customerId;
  const isOwnerGuest =
    Boolean(actor.guestSessionHash) &&
    order.guest_session_hash === actor.guestSessionHash;
  const isOwnerTable =
    Boolean(actor.tableSessionId) &&
    order.table_session_id === actor.tableSessionId;

  if (!isAuthorizedStaff && !isOwnerCustomer && !isOwnerGuest && !isOwnerTable) {
    return apiError(
      "FORBIDDEN",
      "You do not have permission to view this order.",
      403
    );
  }

  return apiOk(order);
}
