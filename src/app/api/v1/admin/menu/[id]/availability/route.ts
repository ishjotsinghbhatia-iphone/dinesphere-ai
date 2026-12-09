import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { toggleAvailabilitySchema } from "@/lib/validators/admin";
import { writeAuditLog } from "@/lib/audit/logger";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireStaffPermission("menu:toggle_availability");
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = toggleAvailabilitySchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Expected boolean `is_available`.",
      400,
      parsed.error.flatten()
    );
  }

  const supabase = await createSupabaseServerClient();
  const restaurantId = guard.tenant.restaurant.id;

  const { data: after, error } = await supabase
    .from("menu_items")
    .update({ is_available: parsed.data.is_available })
    .eq("restaurant_id", restaurantId)
    .eq("id", id)
    .select("id, name, is_available")
    .maybeSingle();

  if (error) {
    return apiError("UPDATE_FAILED", error.message, 500);
  }
  if (!after) {
    return apiError("NOT_FOUND", "Menu item not found.", 404);
  }

  await writeAuditLog({
    restaurantId,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "menu_item.availability_toggled",
    entityType: "menu_items",
    entityId: id,
    afterState: after as Record<string, unknown>,
  });

  return apiOk(after);
}
