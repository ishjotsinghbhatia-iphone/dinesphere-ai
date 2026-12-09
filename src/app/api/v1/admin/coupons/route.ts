import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createCouponSchema } from "@/lib/validators/operations";
import { writeAuditLog } from "@/lib/audit/logger";

export async function GET() {
  const guard = await requireStaffPermission("coupons:read");
  if (!guard.ok) return guard.response;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("coupons")
    .select("*")
    .eq("restaurant_id", guard.tenant.restaurant.id)
    .order("created_at", { ascending: false });

  if (error) return apiError("FETCH_FAILED", error.message, 500);
  return apiOk(data ?? [], { total: (data ?? []).length });
}

export async function POST(request: Request) {
  const guard = await requireStaffPermission("coupons:write");
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = createCouponSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Invalid coupon details.",
      400,
      parsed.error.flatten()
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("coupons")
    .insert({
      restaurant_id: guard.tenant.restaurant.id,
      ...parsed.data,
      valid_until: parsed.data.valid_until || null,
      is_demo: false,
    })
    .select("*")
    .single();

  if (error) {
    return apiError("CREATE_FAILED", error.message, error.code === "23505" ? 409 : 500);
  }

  await writeAuditLog({
    restaurantId: guard.tenant.restaurant.id,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "coupon.created",
    entityType: "coupons",
    entityId: String(data.id),
    afterState: data as Record<string, unknown>,
  });

  return apiOk(data, undefined, 201);
}
