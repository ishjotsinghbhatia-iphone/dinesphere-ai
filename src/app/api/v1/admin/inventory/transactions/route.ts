import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { isServiceRoleConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { inventoryTransactionSchema } from "@/lib/validators/operations";
import { writeAuditLog } from "@/lib/audit/logger";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = inventoryTransactionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Invalid stock transaction.", 400, parsed.error.flatten());
  }

  // Kitchen staff may log wastage; restock/adjustments require inventory:write
  const neededPermission =
    parsed.data.type === "wastage" ? "inventory:log_wastage" : "inventory:write";
  const guard = await requireStaffPermission(neededPermission);
  if (!guard.ok) return guard.response;

  if (!isServiceRoleConfigured()) {
    return apiError("SERVICE_ROLE_MISSING", "Server service-role key is required.", 503);
  }

  const restaurantId = guard.tenant.restaurant.id;
  const admin = createSupabaseAdminClient();

  const { data: item } = await admin
    .from("inventory_items")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .eq("id", parsed.data.inventory_item_id)
    .maybeSingle();

  if (!item) return apiError("NOT_FOUND", "Inventory item not found.", 404);

  const delta =
    parsed.data.type === "purchase"
      ? parsed.data.quantity
      : parsed.data.type === "adjustment"
      ? parsed.data.quantity - Number(item.current_stock)
      : -parsed.data.quantity;

  const nextStock = Math.max(
    0,
    Number((Number(item.current_stock) + delta).toFixed(3))
  );

  const { data: updated, error } = await admin
    .from("inventory_items")
    .update({ current_stock: nextStock })
    .eq("id", item.id)
    .select("*")
    .single();

  if (error) return apiError("UPDATE_FAILED", error.message, 500);

  await admin.from("inventory_transactions").insert({
    restaurant_id: restaurantId,
    inventory_item_id: item.id,
    type: parsed.data.type,
    quantity_delta: Number(delta.toFixed(3)),
    reason: parsed.data.reason,
    staff_id: guard.actor.staffId,
    is_demo: Boolean(item.is_demo),
  });

  await writeAuditLog({
    restaurantId,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: `inventory.${parsed.data.type}`,
    entityType: "inventory_items",
    entityId: String(item.id),
    beforeState: { current_stock: item.current_stock },
    afterState: { current_stock: nextStock, reason: parsed.data.reason },
  });

  return apiOk(updated, undefined, 201);
}
