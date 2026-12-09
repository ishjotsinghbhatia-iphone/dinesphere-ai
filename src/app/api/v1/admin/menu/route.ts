import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createMenuItemSchema, slugify } from "@/lib/validators/admin";
import { writeAuditLog } from "@/lib/audit/logger";
import { fetchMenuItemsFromDb } from "@/lib/menu/repository";

export async function GET() {
  const guard = await requireStaffPermission("menu:read");
  if (!guard.ok) return guard.response;

  const { items } = await fetchMenuItemsFromDb({ sort: "popular" });
  return apiOk(items, { total: items.length });
}

export async function POST(request: Request) {
  const guard = await requireStaffPermission("menu:write");
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = createMenuItemSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Invalid menu item payload.",
      400,
      parsed.error.flatten()
    );
  }

  const restaurantId = guard.tenant.restaurant.id;
  const slug = slugify(parsed.data.slug || parsed.data.name);
  if (!slug) {
    return apiError("INVALID_SLUG", "Item name must contain alphanumeric characters.", 400);
  }

  const supabase = await createSupabaseServerClient();
  const { variants, addons, ...itemFields } = parsed.data;

  const { data: created, error } = await supabase
    .from("menu_items")
    .insert({
      restaurant_id: restaurantId,
      ...itemFields,
      slug,
      image_url: itemFields.image_url || null,
      serving_size: itemFields.serving_size || null,
      calories: itemFields.calories ?? null,
      is_demo: false,
    })
    .select("*")
    .single();

  if (error || !created) {
    const status = error?.code === "23505" ? 409 : 500;
    return apiError("CREATE_FAILED", error?.message ?? "Failed to create item", status);
  }

  if (variants && variants.length > 0) {
    await supabase.from("menu_item_variants").insert(
      variants.map((v, i) => ({
        restaurant_id: restaurantId,
        menu_item_id: created.id,
        ...v,
        sort_order: i + 1,
        is_demo: false,
      }))
    );
  }

  if (addons && addons.length > 0) {
    await supabase.from("menu_item_addons").insert(
      addons.map((a) => ({
        restaurant_id: restaurantId,
        menu_item_id: created.id,
        ...a,
        max_selectable: 1,
        is_demo: false,
      }))
    );
  }

  await writeAuditLog({
    restaurantId,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "menu_item.created",
    entityType: "menu_items",
    entityId: String(created.id),
    afterState: created as Record<string, unknown>,
  });

  return apiOk(created, undefined, 201);
}
