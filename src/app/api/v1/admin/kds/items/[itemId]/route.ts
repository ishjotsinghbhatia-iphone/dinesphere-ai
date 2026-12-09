import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { isServiceRoleConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  deriveParentOrderStatusFromItems,
  updateKdsItemSchema,
} from "@/lib/kds/helpers";
import { writeAuditLog } from "@/lib/audit/logger";
import type { KdsItemStatus, OrderStatus } from "@/types/domain";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ itemId: string }> }
) {
  const guard = await requireStaffPermission("kds:update");
  if (!guard.ok) return guard.response;

  if (!isServiceRoleConfigured()) {
    return apiError("SERVICE_ROLE_MISSING", "Server service-role key is required.", 503);
  }

  const { itemId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateKdsItemSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Invalid KDS item status.",
      400,
      parsed.error.flatten()
    );
  }

  const restaurantId = guard.tenant.restaurant.id;
  const admin = createSupabaseAdminClient();

  const { data: item, error: itemErr } = await admin
    .from("order_items")
    .select("id, order_id, item_name, kds_status, is_demo")
    .eq("restaurant_id", restaurantId)
    .eq("id", itemId)
    .maybeSingle();

  if (itemErr || !item) {
    return apiError("ITEM_NOT_FOUND", "Kitchen order item not found.", 404);
  }

  const { data: updatedItem, error: updErr } = await admin
    .from("order_items")
    .update({ kds_status: parsed.data.kds_status })
    .eq("restaurant_id", restaurantId)
    .eq("id", itemId)
    .select("*")
    .single();

  if (updErr || !updatedItem) {
    return apiError("UPDATE_FAILED", updErr?.message ?? "Failed to update KDS item.", 500);
  }

  // Check if sibling items trigger an automatic parent order transition
  let autoOrderStatus: OrderStatus | null = null;
  const [{ data: parentOrder }, { data: allItems }] = await Promise.all([
    admin
      .from("orders")
      .select("id, status, is_demo")
      .eq("restaurant_id", restaurantId)
      .eq("id", item.order_id)
      .maybeSingle(),
    admin
      .from("order_items")
      .select("kds_status")
      .eq("restaurant_id", restaurantId)
      .eq("order_id", item.order_id),
  ]);

  if (parentOrder && allItems) {
    const derived = deriveParentOrderStatusFromItems(
      parentOrder.status as OrderStatus,
      allItems.map((row) => row.kds_status as KdsItemStatus)
    );

    if (derived && derived !== parentOrder.status) {
      const orderUpdates: Record<string, unknown> = { status: derived };
      if (derived === "ready") {
        orderUpdates.ready_at = new Date().toISOString();
      }
      await admin
        .from("orders")
        .update(orderUpdates)
        .eq("id", parentOrder.id);

      await admin.from("order_status_history").insert({
        restaurant_id: restaurantId,
        order_id: parentOrder.id,
        from_status: parentOrder.status,
        to_status: derived,
        changed_by_staff_id: guard.actor.staffId,
        note: `Auto-updated via KDS item '${item.item_name}'`,
        is_demo: Boolean(parentOrder.is_demo),
      });
      autoOrderStatus = derived;
    }
  }

  await writeAuditLog({
    restaurantId,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "kds.item_status_updated",
    entityType: "order_items",
    entityId: itemId,
    beforeState: { kds_status: item.kds_status },
    afterState: {
      kds_status: parsed.data.kds_status,
      auto_order_status: autoOrderStatus,
    },
  });

  return apiOk({
    item: updatedItem,
    autoOrderStatus,
  });
}
