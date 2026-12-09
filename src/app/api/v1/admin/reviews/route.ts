import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { updateReviewSchema } from "@/lib/validators/operations";
import { writeAuditLog } from "@/lib/audit/logger";

export async function GET() {
  const guard = await requireStaffPermission("reviews:moderate");
  if (!guard.ok) return guard.response;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("reviews")
    .select("*, menu_items ( name )")
    .eq("restaurant_id", guard.tenant.restaurant.id)
    .order("created_at", { ascending: false })
    .limit(150);

  if (error) return apiError("FETCH_FAILED", error.message, 500);
  return apiOk(data ?? [], { total: (data ?? []).length });
}

export async function PATCH(request: Request) {
  const guard = await requireStaffPermission("reviews:moderate");
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = updateReviewSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid review update.", 400, parsed.error.flatten());
  }

  const supabase = await createSupabaseServerClient();
  const updates: Record<string, unknown> = {};
  if (parsed.data.is_published !== undefined) {
    updates.is_published = parsed.data.is_published;
  }
  if (parsed.data.staff_reply !== undefined) {
    updates.staff_reply = parsed.data.staff_reply || null;
    updates.replied_by_staff_id = guard.actor.staffId;
    updates.replied_at = new Date().toISOString();
  }

  const { data, error } = await supabase
    .from("reviews")
    .update(updates)
    .eq("restaurant_id", guard.tenant.restaurant.id)
    .eq("id", parsed.data.id)
    .select("*")
    .maybeSingle();

  if (error) return apiError("UPDATE_FAILED", error.message, 500);
  if (!data) return apiError("NOT_FOUND", "Review not found.", 404);

  await writeAuditLog({
    restaurantId: guard.tenant.restaurant.id,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "review.moderated",
    entityType: "reviews",
    entityId: parsed.data.id,
    afterState: updates,
  });

  return apiOk(data);
}
