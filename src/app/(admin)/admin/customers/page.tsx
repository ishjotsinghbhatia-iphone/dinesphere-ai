import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { hasPermission, isStaffRole } from "@/lib/auth/rbac";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import {
  CustomersManager,
  type AdminCustomerRow,
} from "@/components/admin/customers-manager";

export default async function AdminCustomersPage() {
  const tenant = await getActiveTenant();
  if (!tenant.connected) {
    return <DatabaseSetupNotice section="Customers & Loyalty" />;
  }

  const [actor, supabase] = await Promise.all([
    resolveActor(tenant.restaurant.id),
    createSupabaseServerClient(),
  ]);
  const role = isStaffRole(actor.role) ? actor.role : "owner";

  const { data } = await supabase
    .from("customers")
    .select(
      `
      id, full_name, email, phone, preferred_language, segment,
      total_orders, total_spent,
      loyalty_accounts ( points_balance, tier )
    `
    )
    .eq("restaurant_id", tenant.restaurant.id)
    .order("total_spent", { ascending: false })
    .limit(150);

  const rows: AdminCustomerRow[] = (data ?? []).map((c) => {
    const acc = Array.isArray(c.loyalty_accounts)
      ? c.loyalty_accounts[0]
      : c.loyalty_accounts;
    return {
      id: String(c.id),
      full_name: String(c.full_name),
      email: (c.email as string | null) ?? null,
      phone: (c.phone as string | null) ?? null,
      preferred_language: String(c.preferred_language ?? "en"),
      segment: String(c.segment ?? "new"),
      total_orders: Number(c.total_orders ?? 0),
      total_spent: Number(c.total_spent ?? 0),
      points_balance: Number(
        (acc as Record<string, unknown> | null)?.points_balance ?? 0
      ),
      loyalty_tier: String(
        (acc as Record<string, unknown> | null)?.tier ?? "bronze"
      ),
    };
  });

  return (
    <CustomersManager
      initialCustomers={rows}
      canAdjustLoyalty={hasPermission(role, "loyalty:adjust")}
    />
  );
}
