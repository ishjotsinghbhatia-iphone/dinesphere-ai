import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const guard = await requireStaffPermission("audit_logs:read");
  if (!guard.ok) return guard.response;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("audit_logs")
    .select("*, staff_members ( full_name, email )")
    .eq("restaurant_id", guard.tenant.restaurant.id)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) return apiError("FETCH_FAILED", error.message, 500);
  return apiOk(data ?? [], { total: (data ?? []).length });
}
