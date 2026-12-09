import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { hasPermission, isStaffRole } from "@/lib/auth/rbac";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import {
  CategoriesManager,
  type AdminCategoryRow,
} from "@/components/admin/categories-manager";

export default async function AdminCategoriesPage() {
  const tenant = await getActiveTenant();
  if (!tenant.connected) {
    return <DatabaseSetupNotice section="Category Management" />;
  }

  const actor = await resolveActor(tenant.restaurant.id);
  const role = isStaffRole(actor.role) ? actor.role : "owner";
  const canEdit = hasPermission(role, "categories:write");

  const supabase = await createSupabaseServerClient();
  const [{ data: categories }, { data: items }] = await Promise.all([
    supabase
      .from("menu_categories")
      .select("id, name, slug, description, sort_order, is_active")
      .eq("restaurant_id", tenant.restaurant.id)
      .order("sort_order", { ascending: true }),
    supabase
      .from("menu_items")
      .select("category_id")
      .eq("restaurant_id", tenant.restaurant.id),
  ]);

  const counts = new Map<string, number>();
  for (const i of items ?? []) {
    const cid = String(i.category_id);
    counts.set(cid, (counts.get(cid) ?? 0) + 1);
  }

  const rows: AdminCategoryRow[] = (categories ?? []).map((c) => ({
    id: String(c.id),
    name: String(c.name),
    slug: String(c.slug),
    description: (c.description as string | null) ?? null,
    sort_order: Number(c.sort_order ?? 0),
    is_active: Boolean(c.is_active),
    item_count: counts.get(String(c.id)) ?? 0,
  }));

  return <CategoriesManager initialCategories={rows} canEdit={canEdit} />;
}
