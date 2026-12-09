import { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const guard = await requireStaffPermission("billing:read_all");
  if (!guard.ok) return guard.response;

  const sp = request.nextUrl.searchParams;
  const status = sp.get("paymentStatus") ?? "all";
  const demo = sp.get("demo") ?? "all";
  const q = sp.get("q")?.trim().toLowerCase() ?? "";

  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("invoices")
    .select(
      `
      id, order_id, invoice_number, issued_at, customer_snapshot,
      subtotal, discount_amount, cgst_amount, sgst_amount, service_charge_amount,
      delivery_fee_amount, grand_total, payment_method_summary, payment_status, is_demo,
      orders ( order_number, order_type, status )
    `
    )
    .eq("restaurant_id", guard.tenant.restaurant.id)
    .order("issued_at", { ascending: false })
    .limit(200);

  if (status !== "all") {
    query = query.eq("payment_status", status);
  }
  if (demo === "live") {
    query = query.eq("is_demo", false);
  } else if (demo === "demo") {
    query = query.eq("is_demo", true);
  }

  const { data, error } = await query;
  if (error) {
    return apiError("FETCH_FAILED", error.message, 500);
  }

  let rows = data ?? [];
  if (q) {
    rows = rows.filter((inv) => {
      const cust = inv.customer_snapshot as { name?: string } | null;
      return (
        String(inv.invoice_number).toLowerCase().includes(q) ||
        String(cust?.name ?? "")
          .toLowerCase()
          .includes(q)
      );
    });
  }

  return apiOk(rows, { total: rows.length });
}
