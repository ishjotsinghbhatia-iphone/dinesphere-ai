import Link from "next/link";
import {
  IndianRupee,
  ClipboardList,
  QrCode,
  Utensils,
  AlertTriangle,
  ArrowRight,
  FolderKanban,
} from "lucide-react";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { paiseToRupees, rupeesToPaise } from "@/lib/billing/money";
import { formatINRCompact } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";

export default async function AdminOverviewPage() {
  const tenant = await getActiveTenant();

  if (!tenant.connected) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-stone-900">
            Business Overview
          </h1>
          <p className="text-sm text-stone-500">
            {tenant.restaurant.name} — Multi-Tenant SaaS Admin Dashboard
          </p>
        </div>
        <DatabaseSetupNotice section="Live Restaurant Operations & KPIs" />
      </div>
    );
  }

  const supabase = await createSupabaseServerClient();
  const restaurantId = tenant.restaurant.id;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [
    { data: orders },
    { data: tables },
    { data: menuItems },
    { data: inventory },
  ] = await Promise.all([
    supabase
      .from("orders")
      .select(
        "id, order_number, order_type, status, customer_name, grand_total, payment_status, placed_at, is_demo"
      )
      .eq("restaurant_id", restaurantId)
      .order("placed_at", { ascending: false })
      .limit(350),
    supabase
      .from("dining_tables")
      .select("id, status")
      .eq("restaurant_id", restaurantId),
    supabase
      .from("menu_items")
      .select("id, is_available")
      .eq("restaurant_id", restaurantId),
    supabase
      .from("inventory_items")
      .select("id, name, current_stock, reorder_level, unit")
      .eq("restaurant_id", restaurantId)
      .eq("is_active", true),
  ]);

  const allOrders = orders ?? [];
  const activeStatuses = new Set(["pending", "accepted", "preparing", "ready", "served"]);
  const activeOrders = allOrders.filter((o) => activeStatuses.has(String(o.status)));
  const todayOrders = allOrders.filter(
    (o) => new Date(String(o.placed_at)) >= startOfToday
  );

  const totalRevenue = paiseToRupees(
    allOrders
      .filter((o) => o.status === "completed")
      .reduce((sum, o) => sum + rupeesToPaise(Number(o.grand_total ?? 0)), 0)
  );
  const todayRevenue = paiseToRupees(
    todayOrders
      .filter((o) => o.status !== "cancelled")
      .reduce((sum, o) => sum + rupeesToPaise(Number(o.grand_total ?? 0)), 0)
  );

  const occupiedTables = (tables ?? []).filter(
    (t) => t.status === "occupied" || t.status === "billing"
  ).length;
  const availableMenu = (menuItems ?? []).filter((m) => m.is_available).length;
  const lowStock = (inventory ?? []).filter(
    (inv) => Number(inv.current_stock) <= Number(inv.reorder_level)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-bold text-stone-900">
            Business Overview
          </h1>
          <p className="text-sm text-stone-500">
            Live operations summary for {tenant.restaurant.name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/admin/menu"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C2410C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9A3412]"
          >
            <Utensils className="h-3.5 w-3.5" />
            Manage Menu
          </Link>
          <Link
            href="/admin/tables"
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
          >
            <QrCode className="h-3.5 w-3.5" />
            Tables & QR
          </Link>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Completed Revenue (60d)</span>
              <IndianRupee className="h-4 w-4 text-[#C2410C]" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold tabular-price">
              {formatINRCompact(totalRevenue)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-stone-500">
            Today: <strong className="text-stone-800">{formatINRCompact(todayRevenue)}</strong> ({todayOrders.length} orders)
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Active Live Orders</span>
              <ClipboardList className="h-4 w-4 text-[#C2410C]" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold tabular-price">
              {activeOrders.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-stone-500">
            Total tracked orders: {allOrders.length}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Table Occupancy</span>
              <QrCode className="h-4 w-4 text-[#C2410C]" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold tabular-price">
              {occupiedTables} / {(tables ?? []).length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-stone-500">
            <Link href="/admin/tables" className="text-[#C2410C] font-medium hover:underline">
              Open floor & QR manager →
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Menu Availability</span>
              <Utensils className="h-4 w-4 text-[#C2410C]" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold tabular-price">
              {availableMenu} / {(menuItems ?? []).length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-stone-500">
            {(menuItems ?? []).length - availableMenu} marked sold out
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions & Low Stock Alerts */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle>Recent Orders</CardTitle>
            <CardDescription>Latest incoming and completed transactions</CardDescription>
          </CardHeader>
          <CardContent>
            {allOrders.length === 0 ? (
              <p className="text-sm text-stone-500">No orders recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-stone-200 text-stone-500">
                    <tr>
                      <th className="py-2 pr-3 font-semibold">Order #</th>
                      <th className="py-2 pr-3 font-semibold">Customer</th>
                      <th className="py-2 pr-3 font-semibold">Type</th>
                      <th className="py-2 pr-3 font-semibold">Status</th>
                      <th className="py-2 text-right font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {allOrders.slice(0, 8).map((o) => (
                      <tr key={String(o.id)}>
                        <td className="py-2.5 pr-3 font-mono font-semibold text-stone-900">
                          {String(o.order_number)}
                        </td>
                        <td className="py-2.5 pr-3 text-stone-700">
                          {String(o.customer_name)}
                        </td>
                        <td className="py-2.5 pr-3 capitalize text-stone-600">
                          {String(o.order_type).replace("_", " ")}
                        </td>
                        <td className="py-2.5 pr-3">
                          <Badge
                            variant={
                              o.status === "completed"
                                ? "success"
                                : o.status === "cancelled"
                                ? "danger"
                                : "warning"
                            }
                            className="capitalize"
                          >
                            {String(o.status)}
                          </Badge>
                        </td>
                        <td className="py-2.5 text-right font-semibold tabular-price text-stone-900">
                          {formatINRCompact(Number(o.grand_total))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="lg:col-span-4 space-y-4">
          <Card className={lowStock.length > 0 ? "border-amber-200 bg-amber-50/40" : ""}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Low-Stock Alerts ({lowStock.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {lowStock.length === 0 ? (
                <p className="text-stone-500">All tracked ingredients above reorder level.</p>
              ) : (
                lowStock.slice(0, 5).map((item) => (
                  <div
                    key={String(item.id)}
                    className="flex items-center justify-between rounded-lg bg-white px-3 py-2 border border-amber-200/70"
                  >
                    <span className="font-medium text-stone-800">{String(item.name)}</span>
                    <span className="font-mono font-semibold text-amber-800">
                      {Number(item.current_stock)} / {Number(item.reorder_level)}{" "}
                      {String(item.unit)}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Catalog Shortcuts</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <Link
                href="/admin/categories"
                className="flex items-center justify-between rounded-xl border border-stone-200 p-3 hover:bg-stone-50"
              >
                <span className="flex items-center gap-2 font-medium text-stone-800">
                  <FolderKanban className="h-4 w-4 text-[#C2410C]" />
                  Manage Food Categories
                </span>
                <ArrowRight className="h-4 w-4 text-stone-400" />
              </Link>
              <Link
                href="/admin/tables"
                className="flex items-center justify-between rounded-xl border border-stone-200 p-3 hover:bg-stone-50"
              >
                <span className="flex items-center gap-2 font-medium text-stone-800">
                  <QrCode className="h-4 w-4 text-[#C2410C]" />
                  Generate & Print Table QRs
                </span>
                <ArrowRight className="h-4 w-4 text-stone-400" />
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
