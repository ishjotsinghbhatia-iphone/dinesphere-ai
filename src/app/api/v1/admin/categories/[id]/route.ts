import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { slugify, updateCategorySchema } from "@/lib/validators/admin";
import { writeAuditLog } from "@/lib/audit/logger";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireStaffPermission("categories:write");
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateCategorySchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Invalid category update payload.",
      400,
      parsed.error.flatten()
    );
  }

  const supabase = await createSupabaseServerClient();
  const restaurantId = guard.tenant.restaurant.id;

  const { data: before } = await supabase
    .from("menu_categories")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .eq("id", id)
    .maybeSingle();

  if (!before) {
    return apiError("NOT_FOUND", "Category not found.", 404);
  }

  const updates: Record<string, unknown> = { ...parsed.data };
  if (parsed.data.slug) {
    updates.slug = slugify(parsed.data.slug);
  }
  if (updates.image_url === "") {
    updates.image_url = null;
  }

  const { data: after, error } = await supabase
    .from("menu_categories")
    .update(updates)
    .eq("restaurant_id", restaurantId)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return apiError("UPDATE_FAILED", error.message, 500);
  }

  await writeAuditLog({
    restaurantId,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "category.updated",
    entityType: "menu_categories",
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
  const guard = await requireStaffPermission("categories:write");
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  const restaurantId = guard.tenant.restaurant.id;

  const { count } = await supabase
    .from("menu_items")
    .select("id", { count: "exact", head: true })
    .eq("restaurant_id", restaurantId)
    .eq("category_id", id);

  if ((count ?? 0) > 0) {
    return apiError(
      "CATEGORY_IN_USE",
      `Cannot delete category while ${count} menu item(s) belong to it. Reassign or remove items first.`,
      409
    );
  }

  const { data: deleted, error } = await supabase
    .from("menu_categories")
    .delete()
    .eq("restaurant_id", restaurantId)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) {
    return apiError("DELETE_FAILED", error.message, 500);
  }
  if (!deleted) {
    return apiError("NOT_FOUND", "Category not found.", 404);
  }

  await writeAuditLog({
    restaurantId,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "category.deleted",
    entityType: "menu_categories",
    entityId: id,
    beforeState: deleted as Record<string, unknown>,
  });

  return apiOk({ deleted: true, id });
}
