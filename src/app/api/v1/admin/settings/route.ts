import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { updateSettingsSchema } from "@/lib/validators/operations";
import { writeAuditLog } from "@/lib/audit/logger";

export async function GET() {
  const guard = await requireStaffPermission("settings:manage");
  if (!guard.ok) return guard.response;

  return apiOk({
    restaurant: guard.tenant.restaurant,
    settings: guard.tenant.settings,
  });
}

export async function PATCH(request: Request) {
  const guard = await requireStaffPermission("settings:manage");
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid settings update.", 400, parsed.error.flatten());
  }

  const supabase = await createSupabaseServerClient();
  const restaurantId = guard.tenant.restaurant.id;

  if (parsed.data.restaurant && Object.keys(parsed.data.restaurant).length > 0) {
    const { error } = await supabase
      .from("restaurants")
      .update(parsed.data.restaurant)
      .eq("id", restaurantId);
    if (error) return apiError("RESTAURANT_UPDATE_FAILED", error.message, 500);
  }

  if (parsed.data.settings && Object.keys(parsed.data.settings).length > 0) {
    const { error } = await supabase
      .from("restaurant_settings")
      .update(parsed.data.settings)
      .eq("restaurant_id", restaurantId);
    if (error) return apiError("SETTINGS_UPDATE_FAILED", error.message, 500);
  }

  await writeAuditLog({
    restaurantId,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "settings.updated",
    entityType: "restaurant_settings",
    entityId: restaurantId,
    afterState: parsed.data as Record<string, unknown>,
  });

  return apiOk({ updated: true });
}
