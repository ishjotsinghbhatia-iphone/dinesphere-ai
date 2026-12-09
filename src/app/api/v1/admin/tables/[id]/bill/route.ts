import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { isServiceRoleConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { paiseToRupees, rupeesToPaise } from "@/lib/billing/money";
import { writeAuditLog } from "@/lib/audit/logger";

/**
 * Generates a consolidated Table-Wise Bill across all active/unpaid orders
 * on a dining table and transitions the table into `billing` state.
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireStaffPermission("tables:bill_and_clear");
  if (!guard.ok) return guard.response;

  if (!isServiceRoleConfigured()) {
    return apiError("SERVICE_ROLE_MISSING", "Server service-role key is required.", 503);
  }

  const { id } = await context.params;
  const restaurantId = guard.tenant.restaurant.id;
  const admin = createSupabaseAdminClient();

  const { data: table } = await admin
    .from("dining_tables")
    .select("id, table_number, label, zone, status")
    .eq("restaurant_id", restaurantId)
    .eq("id", id)
    .maybeSingle();

  if (!table) {
    return apiError("TABLE_NOT_FOUND", "Dining table not found.", 404);
  }

  const { data: orders } = await admin
    .from("orders")
    .select(
      `
      id, order_number, status, subtotal, discount_amount,
      cgst_amount, sgst_amount, service_charge_amount, grand_total,
      payment_status, placed_at,
      order_items ( id, item_name, variant_name, quantity, unit_price, line_total ),
      invoices ( id, invoice_number, payment_status )
    `
    )
    .eq("restaurant_id", restaurantId)
    .eq("table_id", id)
    .in("status", ["pending", "accepted", "preparing", "ready", "served"])
    .order("placed_at", { ascending: true });

  const activeOrders = orders ?? [];
  if (activeOrders.length === 0) {
    return apiError(
      "NO_ACTIVE_ORDERS",
      `Table ${table.table_number} has no open orders to bill.`,
      400
    );
  }

  const sumPaise = (field: keyof (typeof activeOrders)[number]) =>
    activeOrders.reduce(
      (sum, o) => sum + rupeesToPaise(Number(o[field] ?? 0)),
      0
    );

  const unpaidOrders = activeOrders.filter((o) => o.payment_status !== "paid");
  const balanceDuePaise = unpaidOrders.reduce(
    (sum, o) => sum + rupeesToPaise(Number(o.grand_total ?? 0)),
    0
  );

  await Promise.all([
    admin
      .from("dining_tables")
      .update({ status: "billing" })
      .eq("id", table.id),
    admin
      .from("table_sessions")
      .update({ status: "billed" })
      .eq("restaurant_id", restaurantId)
      .eq("table_id", table.id)
      .eq("status", "active"),
  ]);

  await writeAuditLog({
    restaurantId,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "table.bill_generated",
    entityType: "dining_tables",
    entityId: table.id,
    afterState: {
      table_number: table.table_number,
      order_count: activeOrders.length,
      consolidated_total: paiseToRupees(sumPaise("grand_total")),
    },
  });

  return apiOk({
    table,
    orders: activeOrders,
    totals: {
      subtotal: paiseToRupees(sumPaise("subtotal")),
      discount_amount: paiseToRupees(sumPaise("discount_amount")),
      cgst_amount: paiseToRupees(sumPaise("cgst_amount")),
      sgst_amount: paiseToRupees(sumPaise("sgst_amount")),
      service_charge_amount: paiseToRupees(sumPaise("service_charge_amount")),
      grand_total: paiseToRupees(sumPaise("grand_total")),
      balance_due: paiseToRupees(balanceDuePaise),
    },
  });
}
