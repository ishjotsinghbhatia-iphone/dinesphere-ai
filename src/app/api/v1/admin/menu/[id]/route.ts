import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { slugify, updateMenuItemSchema } from "@/lib/validators/admin";
import { writeAuditLog } from "@/lib/audit/logger";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireStaffPermission("menu:write");
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateMenuItemSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Invalid menu item update.",
      400,
      parsed.error.flatten()
    );
  }

  const supabase = await createSupabaseServerClient();
  const restaurantId = guard.tenant.restaurant.id;

  const { data: before } = await supabase
    .from("menu_items")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .eq("id", id)
    .maybeSingle();

  if (!before) {
    return apiError("NOT_FOUND", "Menu item not found.", 404);
  }

  const { variants, addons, ...itemFields } = parsed.data;
  const updates: Record<string, unknown> = { ...itemFields };
  if (itemFields.slug) {
    updates.slug = slugify(itemFields.slug);
  }
  if (updates.image_url === "") {
    updates.image_url = null;
  }

  const { data: after, error } = await supabase
    .from("menu_items")
    .update(updates)
    .eq("restaurant_id", restaurantId)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return apiError("UPDATE_FAILED", error.message, 500);
  }

  if (variants !== undefined) {
    await supabase
      .from("menu_item_variants")
      .delete()
      .eq("restaurant_id", restaurantId)
      .eq("menu_item_id", id);

    if (variants.length > 0) {
      await supabase.from("menu_item_variants").insert(
        variants.map((v, i) => ({
          restaurant_id: restaurantId,
          menu_item_id: id,
          ...v,
          sort_order: i + 1,
          is_demo: false,
        }))
      );
    }
  }

  if (addons !== undefined) {
    await supabase
      .from("menu_item_addons")
      .delete()
      .eq("restaurant_id", restaurantId)
      .eq("menu_item_id", id);

    if (addons.length > 0) {
      await supabase.from("menu_item_addons").insert(
        addons.map((a) => ({
          restaurant_id: restaurantId,
          menu_item_id: id,
          ...a,
          max_selectable: 1,
          is_demo: false,
        }))
      );
    }
  }

  await writeAuditLog({
    restaurantId,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "menu_item.updated",
    entityType: "menu_items",
    entityId: id,
    beforeState: before as Record<string, unknown>,
    afterState: after as Record<string, unknown>,
  });

  return apiOk(after);
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireStaffPermission("menu:write");
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  const restaurantId = guard.tenant.restaurant.id;

  const { data: deleted, error } = await supabase
    .from("menu_items")
    .delete()
    .eq("restaurant_id", restaurantId)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) {
    return apiError("DELETE_FAILED", error.message, 500);
  }
  if (!deleted) {
    return apiError("NOT_FOUND", "Menu item not found.", 404);
  }

  await writeAuditLog({
    restaurantId,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "menu_item.deleted",
    entityType: "menu_items",
    entityId: id,
    beforeState: deleted as Record<string, unknown>,
  });

  return apiOk({ deleted: true, id });
}
