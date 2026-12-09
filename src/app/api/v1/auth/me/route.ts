import { apiOk } from "@/lib/utils";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { getDefaultAdminRouteForRole, isStaffRole } from "@/lib/auth/rbac";

export async function GET() {
  const tenant = await getActiveTenant();
  const actor = await resolveActor(tenant.restaurant.id);

  return apiOk({
    actor,
    isStaff: isStaffRole(actor.role),
    defaultAdminRoute: isStaffRole(actor.role)
      ? getDefaultAdminRouteForRole(actor.role)
      : null,
  });
}
