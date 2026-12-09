import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { hasPermission, isStaffRole } from "@/lib/auth/rbac";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import {
  InventoryManager,
  type AdminInventoryRow,
} from "@/components/admin/inventory-manager";

export default async function AdminInventoryPage() {
  const tenant = await getActiveTenant();
  if (!tenant.connected) {
    return <DatabaseSetupNotice section="Inventory & Stock Alerts" />;
  }

  const [actor, supabase] = await Promise.all([
    resolveActor(tenant.restaurant.id),
    createSupabaseServerClient(),
  ]);
  const role = isStaffRole(actor.role) ? actor.role : "owner";

  const { data } = await supabase
    .from("inventory_items")
    .select("*")
    .eq("restaurant_id", tenant.restaurant.id)
    .order("name", { ascending: true });

  return (
    <InventoryManager
      initialItems={(data as AdminInventoryRow[] | null) ?? []}
      canWrite={hasPermission(role, "inventory:write")}
      canLogWastage={hasPermission(role, "inventory:log_wastage")}
    />
  );
}
