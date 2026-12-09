import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { hasPermission, isStaffRole } from "@/lib/auth/rbac";
import {
  fetchCategoriesFromDb,
  fetchMenuItemsFromDb,
} from "@/lib/menu/repository";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import { MenuManager } from "@/components/admin/menu-manager";

export default async function AdminMenuPage() {
  const tenant = await getActiveTenant();
  if (!tenant.connected) {
    return <DatabaseSetupNotice section="Menu & Item Availability Management" />;
  }

  const [actor, catRes, menuRes] = await Promise.all([
    resolveActor(tenant.restaurant.id),
    fetchCategoriesFromDb(),
    fetchMenuItemsFromDb({ sort: "popular" }),
  ]);

  const role = isStaffRole(actor.role) ? actor.role : "owner";

  return (
    <MenuManager
      initialItems={menuRes.items}
      categories={catRes.categories}
      canWrite={hasPermission(role, "menu:write")}
      canToggleAvailability={hasPermission(role, "menu:toggle_availability")}
    />
  );
}
