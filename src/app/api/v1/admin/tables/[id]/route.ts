import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { updateTableSchema } from "@/lib/validators/admin";
import { buildTableQrToken, buildTableQrUrl } from "@/lib/qr/generator";
import { writeAuditLog } from "@/lib/audit/logger";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireStaffPermission([
    "tables:manage",
    "tables:bill_and_clear",
  ]);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateTableSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Invalid table update payload.",
      400,
      parsed.error.flatten()
    );
  }

  const supabase = await createSupabaseServerClient();
  const restaurantId = guard.tenant.restaurant.id;

  const { data: before } = await supabase
    .from("dining_tables")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .eq("id", id)
    .maybeSingle();

  if (!before) {
    return apiError("NOT_FOUND", "Table not found.", 404);
  }

  const { regenerate_qr, ...fields } = parsed.data;
  const updates: Record<string, unknown> = { ...fields };

  if (regenerate_qr) {
    updates.qr_token = buildTableQrToken(
      String(fields.table_number ?? before.table_number)
    );
  }

  const { data: after, error } = await supabase
    .from("dining_tables")
    .update(updates)
    .eq("restaurant_id", restaurantId)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return apiError("UPDATE_FAILED", error.message, 500);
  }

  await writeAuditLog({
    restaurantId,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: regenerate_qr ? "table.qr_regenerated" : "table.updated",
    entityType: "dining_tables",
    entityId: id,
    beforeState: before as Record<string, unknown>,
    afterState: after as Record<string, unknown>,
  });

  return apiOk({
    ...after,
    qr_url: buildTableQrUrl(String(after.qr_token)),
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireStaffPermission("tables:manage");
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  const restaurantId = guard.tenant.restaurant.id;

  const { data: deleted, error } = await supabase
    .from("dining_tables")
    .delete()
    .eq("restaurant_id", restaurantId)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) {
    return apiError("DELETE_FAILED", error.message, 500);
  }
  if (!deleted) {
    return apiError("NOT_FOUND", "Table not found.", 404);
  }

  await writeAuditLog({
    restaurantId,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "table.deleted",
    entityType: "dining_tables",
    entityId: id,
    beforeState: deleted as Record<string, unknown>,
  });

  return apiOk({ deleted: true, id });
}
