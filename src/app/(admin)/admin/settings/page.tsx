import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { hasPermission, isStaffRole } from "@/lib/auth/rbac";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import { SettingsManager } from "@/components/admin/settings-manager";

export default async function AdminSettingsPage() {
  const tenant = await getActiveTenant();
  if (!tenant.connected) {
    return <DatabaseSetupNotice section="Restaurant Settings & Demo Controls" />;
  }

  const actor = await resolveActor(tenant.restaurant.id);
  const role = isStaffRole(actor.role) ? actor.role : "owner";

  return (
    <SettingsManager
      restaurant={tenant.restaurant}
      settings={tenant.settings}
      canManageDemo={hasPermission(role, "demo:manage")}
    />
  );
}
