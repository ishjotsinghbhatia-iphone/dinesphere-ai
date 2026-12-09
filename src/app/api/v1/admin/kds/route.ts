import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const KDS_STATUSES = ["pending", "accepted", "preparing", "ready"];

export async function GET() {
  const guard = await requireStaffPermission("kds:view");
  if (!guard.ok) return guard.response;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("orders")
    .select(
      `
      id, order_number, order_type, status, customer_name,
      special_instructions, estimated_prep_minutes,
      placed_at, accepted_at, ready_at, is_demo,
      dining_tables ( id, table_number, label, zone ),
      order_items ( id, item_name, variant_name, addons_snapshot, customisation_notes, quantity, kds_status )
    `
    )
    .eq("restaurant_id", guard.tenant.restaurant.id)
    .in("status", KDS_STATUSES)
    .order("placed_at", { ascending: true });

  if (error) {
    return apiError("KDS_FETCH_FAILED", error.message, 500);
  }

  const tickets = data ?? [];
  const counts = {
    incoming: tickets.filter(
      (t) => t.status === "pending" || t.status === "accepted"
    ).length,
    preparing: tickets.filter((t) => t.status === "preparing").length,
    ready: tickets.filter((t) => t.status === "ready").length,
  };

  return apiOk(tickets, { total: tickets.length, counts });
}
