import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { writeAuditLog } from "@/lib/audit/logger";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireStaffPermission("tables:bill_and_clear");
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  const restaurantId = guard.tenant.restaurant.id;

  const { data: table } = await supabase
    .from("dining_tables")
    .select("id, table_number, status")
    .eq("restaurant_id", restaurantId)
    .eq("id", id)
    .maybeSingle();

  if (!table) {
    return apiError("NOT_FOUND", "Table not found.", 404);
  }

  const nowIso = new Date().toISOString();

  await supabase
    .from("table_sessions")
    .update({ status: "closed", closed_at: nowIso })
    .eq("restaurant_id", restaurantId)
    .eq("table_id", id)
    .in("status", ["active", "billed"]);

  const { data: updated, error } = await supabase
    .from("dining_tables")
    .update({ status: "available" })
    .eq("restaurant_id", restaurantId)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return apiError("CLEAR_FAILED", error.message, 500);
  }

  await writeAuditLog({
    restaurantId,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "table.cleared",
    entityType: "dining_tables",
    entityId: id,
    beforeState: table as Record<string, unknown>,
    afterState: updated as Record<string, unknown>,
  });

  return apiOk({ cleared: true, table: updated });
}
