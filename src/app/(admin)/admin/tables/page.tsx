import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { hasPermission, isStaffRole } from "@/lib/auth/rbac";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildTableQrUrl } from "@/lib/qr/generator";
import { paiseToRupees, rupeesToPaise } from "@/lib/billing/money";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import {
  TablesManager,
  type AdminTableRow,
} from "@/components/admin/tables-manager";
import type { TableStatus } from "@/types/domain";

export default async function AdminTablesPage() {
  const tenant = await getActiveTenant();
  if (!tenant.connected) {
    return <DatabaseSetupNotice section="Table & QR Management" />;
  }

  const actor = await resolveActor(tenant.restaurant.id);
  const role = isStaffRole(actor.role) ? actor.role : "owner";
  const supabase = await createSupabaseServerClient();

  const [{ data: tables }, { data: activeOrders }] = await Promise.all([
    supabase
      .from("dining_tables")
      .select("*")
      .eq("restaurant_id", tenant.restaurant.id)
      .order("table_number", { ascending: true }),
    supabase
      .from("orders")
      .select("table_id, grand_total")
      .eq("restaurant_id", tenant.restaurant.id)
      .not("table_id", "is", null)
      .in("status", ["pending", "accepted", "preparing", "ready", "served"]),
  ]);

  const statsMap = new Map<string, { count: number; totalPaise: number }>();
  for (const ord of activeOrders ?? []) {
    const tid = String(ord.table_id);
    const cur = statsMap.get(tid) ?? { count: 0, totalPaise: 0 };
    cur.count += 1;
    cur.totalPaise += rupeesToPaise(Number(ord.grand_total ?? 0));
    statsMap.set(tid, cur);
  }

  const rows: AdminTableRow[] = (tables ?? []).map((t) => {
    const st = statsMap.get(String(t.id));
    return {
      id: String(t.id),
      table_number: String(t.table_number),
      label: (t.label as string | null) ?? null,
      zone: String(t.zone ?? "Indoor"),
      capacity: Number(t.capacity ?? 4),
      qr_token: String(t.qr_token),
      qr_url: buildTableQrUrl(String(t.qr_token)),
      status: t.status as TableStatus,
      active_order_count: st?.count ?? 0,
      active_order_total: paiseToRupees(st?.totalPaise ?? 0),
    };
  });

  return (
    <TablesManager
      initialTables={rows}
      canManage={hasPermission(role, "tables:manage")}
      canBillAndClear={hasPermission(role, "tables:bill_and_clear")}
    />
  );
}
