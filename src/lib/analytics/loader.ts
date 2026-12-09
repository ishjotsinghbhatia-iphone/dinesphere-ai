import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  computeRestaurantAnalytics,
  type RestaurantAnalyticsReport,
} from "@/lib/analytics/aggregator";

export async function loadRestaurantAnalyticsFromDb(
  restaurantId: string,
  demoFilter: "all" | "live" | "demo" = "all"
): Promise<RestaurantAnalyticsReport> {
  const admin = createSupabaseAdminClient();

  let ordersQuery = admin
    .from("orders")
    .select(
      "id, status, customer_id, grand_total, discount_amount, coupon_code, placed_at, order_type"
    )
    .eq("restaurant_id", restaurantId)
    .order("placed_at", { ascending: false })
    .limit(1000);

  if (demoFilter === "live") ordersQuery = ordersQuery.eq("is_demo", false);
  if (demoFilter === "demo") ordersQuery = ordersQuery.eq("is_demo", true);

  const [{ data: orders }, { data: orderItems }, { data: menuItems }, { data: customers }] =
    await Promise.all([
      ordersQuery,
      admin
        .from("order_items")
        .select("order_id, menu_item_id, item_name, quantity, line_total")
        .eq("restaurant_id", restaurantId)
        .limit(4000),
      admin
        .from("menu_items")
        .select("id, name, is_available, menu_categories ( name )")
        .eq("restaurant_id", restaurantId),
      admin
        .from("customers")
        .select("id, segment, total_orders")
        .eq("restaurant_id", restaurantId),
    ]);

  return computeRestaurantAnalytics({
    orders: (orders ?? []).map((o) => ({
      id: String(o.id),
      status: String(o.status),
      customer_id: (o.customer_id as string | null) ?? null,
      grand_total: Number(o.grand_total ?? 0),
      discount_amount: Number(o.discount_amount ?? 0),
      coupon_code: (o.coupon_code as string | null) ?? null,
      placed_at: String(o.placed_at),
      order_type: String(o.order_type),
    })),
    orderItems: (orderItems ?? []).map((i) => ({
      order_id: String(i.order_id),
      menu_item_id: (i.menu_item_id as string | null) ?? null,
      item_name: String(i.item_name),
      quantity: Number(i.quantity ?? 1),
      line_total: Number(i.line_total ?? 0),
    })),
    menuCatalog: (menuItems ?? []).map((m) => {
      const cat = Array.isArray(m.menu_categories)
        ? m.menu_categories[0]
        : m.menu_categories;
      return {
        id: String(m.id),
        name: String(m.name),
        category_name: String(
          (cat as Record<string, unknown> | null)?.name ?? "Menu"
        ),
        is_available: Boolean(m.is_available),
      };
    }),
    customers: (customers ?? []).map((c) => ({
      id: String(c.id),
      segment: String(c.segment ?? "new"),
      total_orders: Number(c.total_orders ?? 0),
    })),
  });
}
