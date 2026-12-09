import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { isServiceRoleConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const guard = await requireStaffPermission("demo:manage");
  if (!guard.ok) return guard.response;

  if (!isServiceRoleConfigured()) {
    return apiError("SERVICE_ROLE_MISSING", "Server service-role key is required.", 503);
  }

  const restaurantId = guard.tenant.restaurant.id;
  const admin = createSupabaseAdminClient();

  const [demoOrders, liveOrders, demoMenu, demoCustomers] = await Promise.all([
    admin
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("restaurant_id", restaurantId)
      .eq("is_demo", true),
    admin
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("restaurant_id", restaurantId)
      .eq("is_demo", false),
    admin
      .from("menu_items")
      .select("id", { count: "exact", head: true })
      .eq("restaurant_id", restaurantId)
      .eq("is_demo", true),
    admin
      .from("customers")
      .select("id", { count: "exact", head: true })
      .eq("restaurant_id", restaurantId)
      .eq("is_demo", true),
  ]);

  return apiOk({
    demo_mode_enabled: guard.tenant.settings.demo_mode_enabled,
    counts: {
      demo_orders: demoOrders.count ?? 0,
      live_orders_protected: liveOrders.count ?? 0,
      demo_menu_items: demoMenu.count ?? 0,
      demo_customers: demoCustomers.count ?? 0,
    },
  });
}
