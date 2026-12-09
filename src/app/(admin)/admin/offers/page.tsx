import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { hasPermission, isStaffRole } from "@/lib/auth/rbac";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import {
  OffersManager,
  type AdminCouponRow,
} from "@/components/admin/offers-manager";

export default async function AdminOffersPage() {
  const tenant = await getActiveTenant();
  if (!tenant.connected) {
    return <DatabaseSetupNotice section="Offers & Coupons" />;
  }

  const [actor, supabase] = await Promise.all([
    resolveActor(tenant.restaurant.id),
    createSupabaseServerClient(),
  ]);
  const role = isStaffRole(actor.role) ? actor.role : "owner";

  const { data } = await supabase
    .from("coupons")
    .select("*")
    .eq("restaurant_id", tenant.restaurant.id)
    .order("created_at", { ascending: false });

  return (
    <OffersManager
      initialCoupons={(data as AdminCouponRow[] | null) ?? []}
      canWrite={hasPermission(role, "coupons:write")}
    />
  );
}
