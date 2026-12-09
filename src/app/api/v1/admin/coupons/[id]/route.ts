import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { updateCouponSchema } from "@/lib/validators/operations";
import { writeAuditLog } from "@/lib/audit/logger";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireStaffPermission("coupons:write");
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateCouponSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid coupon update.", 400, parsed.error.flatten());
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("coupons")
    .update({
      ...parsed.data,
      ...(parsed.data.valid_until === "" ? { valid_until: null } : {}),
    })
    .eq("restaurant_id", guard.tenant.restaurant.id)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) return apiError("UPDATE_FAILED", error.message, 500);
  if (!data) return apiError("NOT_FOUND", "Coupon not found.", 404);

  await writeAuditLog({
    restaurantId: guard.tenant.restaurant.id,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "coupon.updated",
    entityType: "coupons",
    entityId: id,
    afterState: data as Record<string, unknown>,
  });

  return apiOk(data);
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireStaffPermission("coupons:write");
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("coupons")
    .delete()
    .eq("restaurant_id", guard.tenant.restaurant.id)
    .eq("id", id)
    .select("id, code")
    .maybeSingle();

  if (error) return apiError("DELETE_FAILED", error.message, 500);
  if (!data) return apiError("NOT_FOUND", "Coupon not found.", 404);

  await writeAuditLog({
    restaurantId: guard.tenant.restaurant.id,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "coupon.deleted",
    entityType: "coupons",
    entityId: id,
    beforeState: data as Record<string, unknown>,
  });

  return apiOk({ deleted: true, id });
}
