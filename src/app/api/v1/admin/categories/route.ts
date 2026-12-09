import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createCategorySchema, slugify } from "@/lib/validators/admin";
import { writeAuditLog } from "@/lib/audit/logger";

export async function GET() {
  const guard = await requireStaffPermission("menu:read");
  if (!guard.ok) return guard.response;

  const supabase = await createSupabaseServerClient();
  const restaurantId = guard.tenant.restaurant.id;

  const [{ data: categories, error }, { data: items }] = await Promise.all([
    supabase
      .from("menu_categories")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("sort_order", { ascending: true }),
    supabase
      .from("menu_items")
      .select("category_id")
      .eq("restaurant_id", restaurantId),
  ]);

  if (error) {
    return apiError("FETCH_FAILED", error.message, 500);
  }

  const counts = new Map<string, number>();
  for (const row of items ?? []) {
    const id = String(row.category_id);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  return apiOk(
    (categories ?? []).map((c) => ({
      ...c,
      item_count: counts.get(String(c.id)) ?? 0,
    }))
  );
}

export async function POST(request: Request) {
  const guard = await requireStaffPermission("categories:write");
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = createCategorySchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Invalid category details.",
      400,
      parsed.error.flatten()
    );
  }

  const slug = slugify(parsed.data.slug || parsed.data.name);
  if (!slug) {
    return apiError("INVALID_SLUG", "Category name must include alphanumeric characters.", 400);
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("menu_categories")
    .insert({
      restaurant_id: guard.tenant.restaurant.id,
      name: parsed.data.name,
      slug,
      description: parsed.data.description || null,
      image_url: parsed.data.image_url || null,
      sort_order: parsed.data.sort_order,
      is_active: parsed.data.is_active,
      is_demo: false,
    })
    .select("*")
    .single();

  if (error) {
    const status = error.code === "23505" ? 409 : 500;
    return apiError("CREATE_FAILED", error.message, status);
  }

  await writeAuditLog({
    restaurantId: guard.tenant.restaurant.id,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "category.created",
    entityType: "menu_categories",
    entityId: String(data.id),
    afterState: data as Record<string, unknown>,
  });

  return apiOk(data, undefined, 201);
}
