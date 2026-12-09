import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { updateStaffSchema } from "@/lib/validators/operations";
import { writeAuditLog } from "@/lib/audit/logger";

export async function GET() {
  const guard = await requireStaffPermission("staff:read");
  if (!guard.ok) return guard.response;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("staff_members")
    .select("id, full_name, email, phone, role, is_active, is_demo, created_at")
    .eq("restaurant_id", guard.tenant.restaurant.id)
    .order("created_at", { ascending: true });

  if (error) return apiError("FETCH_FAILED", error.message, 500);
  return apiOk(data ?? [], { total: (data ?? []).length });
}

export async function PATCH(request: Request) {
  const guard = await requireStaffPermission("staff:manage");
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = updateStaffSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid staff update.", 400, parsed.error.flatten());
  }

  const supabase = await createSupabaseServerClient();
  const updates: Record<string, unknown> = {};
  if (parsed.data.role !== undefined) updates.role = parsed.data.role;
  if (parsed.data.is_active !== undefined) updates.is_active = parsed.data.is_active;

  const { data, error } = await supabase
    .from("staff_members")
    .update(updates)
    .eq("restaurant_id", guard.tenant.restaurant.id)
    .eq("id", parsed.data.id)
    .select("*")
    .maybeSingle();

  if (error) return apiError("UPDATE_FAILED", error.message, 500);
  if (!data) return apiError("NOT_FOUND", "Staff member not found.", 404);

  await writeAuditLog({
    restaurantId: guard.tenant.restaurant.id,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "staff.updated",
    entityType: "staff_members",
    entityId: parsed.data.id,
    afterState: updates,
  });

  return apiOk(data);
}
