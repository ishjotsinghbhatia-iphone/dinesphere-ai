import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { isStaffRole } from "@/lib/auth/rbac";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import { KdsBoard, type KdsTicketRecord } from "@/components/admin/kds-board";

export default async function AdminKdsPage() {
  const tenant = await getActiveTenant();
  if (!tenant.connected) {
    return <DatabaseSetupNotice section="Kitchen Display System (KDS)" />;
  }

  const [actor, supabase] = await Promise.all([
    resolveActor(tenant.restaurant.id),
    createSupabaseServerClient(),
  ]);
  const role = isStaffRole(actor.role) ? actor.role : "kitchen";

  const { data } = await supabase
    .from("orders")
    .select(
      `
      id, order_number, order_type, status, customer_name,
      special_instructions, estimated_prep_minutes, placed_at, is_demo,
      dining_tables ( table_number, label, zone ),
      order_items ( id, item_name, variant_name, addons_snapshot, customisation_notes, quantity, kds_status )
    `
    )
    .eq("restaurant_id", tenant.restaurant.id)
    .in("status", ["pending", "accepted", "preparing", "ready"])
    .order("placed_at", { ascending: true });

  return (
    <KdsBoard
      initialTickets={(data as KdsTicketRecord[] | null) ?? []}
      restaurantId={tenant.restaurant.id}
      staffRole={role}
    />
  );
}
