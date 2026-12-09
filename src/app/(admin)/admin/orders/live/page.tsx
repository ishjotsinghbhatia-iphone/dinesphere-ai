import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { isStaffRole } from "@/lib/auth/rbac";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import {
  LiveOrdersBoard,
  type AdminOrderRecord,
} from "@/components/admin/live-orders-board";

export default async function AdminLiveOrdersPage() {
  const tenant = await getActiveTenant();
  if (!tenant.connected) {
    return <DatabaseSetupNotice section="Live Orders Queue" />;
  }

  const [actor, supabase] = await Promise.all([
    resolveActor(tenant.restaurant.id),
    createSupabaseServerClient(),
  ]);
  const role = isStaffRole(actor.role) ? actor.role : "owner";

  const { data } = await supabase
    .from("orders")
    .select(
      `
      id, order_number, order_type, status, customer_name, customer_phone,
      grand_total, payment_status, special_instructions, estimated_prep_minutes,
      placed_at, is_demo,
      dining_tables ( table_number, label, zone ),
      order_items ( id, item_name, variant_name, customisation_notes, quantity, line_total )
    `
    )
    .eq("restaurant_id", tenant.restaurant.id)
    .in("status", ["pending", "accepted", "preparing", "ready", "served"])
    .order("placed_at", { ascending: true });

  return (
    <LiveOrdersBoard
      initialOrders={(data as AdminOrderRecord[] | null) ?? []}
      restaurantId={tenant.restaurant.id}
      staffRole={role}
    />
  );
}
