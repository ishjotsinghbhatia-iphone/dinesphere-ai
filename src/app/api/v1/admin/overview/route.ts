import { apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { paiseToRupees, rupeesToPaise } from "@/lib/billing/money";

export async function GET() {
  const guard = await requireStaffPermission("analytics:daily_summary");
  if (!guard.ok) return guard.response;

  const { tenant } = guard;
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

  const todayRevenuePaise = todayOrders
    .filter((o) => o.status !== "cancelled")
    .reduce((sum, o) => sum + rupeesToPaise(Number(o.grand_total ?? 0)), 0);

  const totalRevenuePaise = allOrders
    .filter((o) => o.status === "completed")
    .reduce((sum, o) => sum + rupeesToPaise(Number(o.grand_total ?? 0)), 0);

  const allTables = tables ?? [];
  const occupiedTables = allTables.filter(
    (t) => t.status === "occupied" || t.status === "billing"
  ).length;

  const allMenu = menuItems ?? [];
  const availableItems = allMenu.filter((m) => m.is_available).length;

  const lowStockItems = (inventory ?? []).filter(
    (inv) => Number(inv.current_stock) <= Number(inv.reorder_level)
  );

  return apiOk({
    kpis: {
      todayRevenue: paiseToRupees(todayRevenuePaise),
      todayOrdersCount: todayOrders.length,
      totalHistoricalRevenue: paiseToRupees(totalRevenuePaise),
      totalOrdersCount: allOrders.length,
      activeOrdersCount: activeOrders.length,
      occupiedTablesCount: occupiedTables,
      totalTablesCount: allTables.length,
      availableMenuCount: availableItems,
      totalMenuCount: allMenu.length,
      lowStockCount: lowStockItems.length,
    },
    recentOrders: allOrders.slice(0, 8),
    lowStockItems: lowStockItems.slice(0, 6),
  });
}
