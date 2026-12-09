import { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const ACTIVE_STATUSES = ["pending", "accepted", "preparing", "ready", "served"];

export async function GET(request: NextRequest) {
  const guard = await requireStaffPermission("orders:read_all");
  if (!guard.ok) return guard.response;

  const sp = request.nextUrl.searchParams;
  const scope = sp.get("scope") ?? "live"; // live | history | all
  const status = sp.get("status");
  const orderType = sp.get("orderType");
  const demo = sp.get("demo") ?? "all"; // all | demo | live
  const q = sp.get("q")?.trim().toLowerCase() ?? "";

  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("orders")
    .select(
      `
      id, order_number, order_type, status, customer_name, customer_phone,
      subtotal, discount_amount, cgst_amount, sgst_amount, grand_total,
      payment_status, special_instructions, estimated_prep_minutes,
      placed_at, accepted_at, ready_at, completed_at, is_demo,
      dining_tables ( id, table_number, label, zone ),
      order_items ( id, item_name, variant_name, addons_snapshot, customisation_notes, quantity, unit_price, line_total, kds_status ),
      invoices ( id, invoice_number )
    `
    )
    .eq("restaurant_id", guard.tenant.restaurant.id);

  if (scope === "live") {
    query = query.in("status", ACTIVE_STATUSES).order("placed_at", { ascending: true });
  } else if (scope === "history") {
    query = query
      .in("status", ["completed", "cancelled"])
      .order("placed_at", { ascending: false })
      .limit(150);
  } else {
    query = query.order("placed_at", { ascending: false }).limit(150);
  }

  if (status && status !== "all") {
    query = query.eq("status", status);
  }
  if (orderType && orderType !== "all") {
    query = query.eq("order_type", orderType);
  }
  if (demo === "demo") {
    query = query.eq("is_demo", true);
  } else if (demo === "live") {
    query = query.eq("is_demo", false);
  }

  const { data, error } = await query;
  if (error) {
    return apiError("FETCH_FAILED", error.message, 500);
  }

  let rows = data ?? [];
  if (q) {
    rows = rows.filter(
      (r) =>
        String(r.order_number).toLowerCase().includes(q) ||
        String(r.customer_name).toLowerCase().includes(q) ||
        String(r.customer_phone ?? "")
          .toLowerCase()
          .includes(q)
    );
  }

  return apiOk(rows, { total: rows.length, scope });
}
