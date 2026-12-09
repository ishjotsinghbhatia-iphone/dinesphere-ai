import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { hasPermission, isStaffRole } from "@/lib/auth/rbac";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import {
  StaffManager,
  type AdminStaffRow,
  type AuditLogRow,
} from "@/components/admin/staff-manager";

export default async function AdminStaffPage() {
  const tenant = await getActiveTenant();
  if (!tenant.connected) {
    return <DatabaseSetupNotice section="Staff Management & Audit Logs" />;
  }

  const [actor, supabase] = await Promise.all([
    resolveActor(tenant.restaurant.id),
    createSupabaseServerClient(),
  ]);
  const role = isStaffRole(actor.role) ? actor.role : "owner";

  const [{ data: staff }, { data: logs }] = await Promise.all([
    supabase
      .from("staff_members")
      .select("id, full_name, email, phone, role, is_active")
      .eq("restaurant_id", tenant.restaurant.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("audit_logs")
      .select("id, actor_role, action, entity_type, created_at")
      .eq("restaurant_id", tenant.restaurant.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  return (
    <StaffManager
      initialStaff={(staff as AdminStaffRow[] | null) ?? []}
      initialLogs={(logs as AuditLogRow[] | null) ?? []}
      canManageStaff={hasPermission(role, "staff:manage")}
    />
  );
}
