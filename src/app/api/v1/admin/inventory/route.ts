import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createInventoryItemSchema } from "@/lib/validators/operations";
import { writeAuditLog } from "@/lib/audit/logger";

export async function GET() {
  const guard = await requireStaffPermission("inventory:read");
  if (!guard.ok) return guard.response;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("inventory_items")
    .select("*")
    .eq("restaurant_id", guard.tenant.restaurant.id)
    .order("name", { ascending: true });

  if (error) return apiError("FETCH_FAILED", error.message, 500);
  const rows = data ?? [];
  const lowStockCount = rows.filter(
    (r) => Number(r.current_stock) <= Number(r.reorder_level)
  ).length;

  return apiOk(rows, { total: rows.length, lowStockCount });
}

export async function POST(request: Request) {
  const guard = await requireStaffPermission("inventory:write");
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = createInventoryItemSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid inventory item.", 400, parsed.error.flatten());
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("inventory_items")
    .insert({
      restaurant_id: guard.tenant.restaurant.id,
      ...parsed.data,
      supplier_name: parsed.data.supplier_name || null,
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
    action: "inventory.created",
    entityType: "inventory_items",
    entityId: String(data.id),
    afterState: data as Record<string, unknown>,
  });

  return apiOk(data, undefined, 201);
}
