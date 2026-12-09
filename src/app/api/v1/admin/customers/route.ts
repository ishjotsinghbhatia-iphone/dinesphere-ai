import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const guard = await requireStaffPermission("customers:read");
  if (!guard.ok) return guard.response;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("customers")
    .select(
      `
      id, full_name, email, phone, preferred_language, dietary_preferences,
      allergens, spice_preference, segment, total_orders, total_spent,
      last_order_at, is_demo,
      loyalty_accounts ( id, points_balance, lifetime_earned, tier )
    `
    )
    .eq("restaurant_id", guard.tenant.restaurant.id)
    .order("total_spent", { ascending: false })
    .limit(200);

  if (error) return apiError("FETCH_FAILED", error.message, 500);
  return apiOk(data ?? [], { total: (data ?? []).length });
}
