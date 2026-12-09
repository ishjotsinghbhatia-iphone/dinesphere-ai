import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getActiveTenant } from "@/lib/tenant/resolver";
import type { DietaryType, SpiceLevel } from "@/types/domain";
import type { MenuQueryFilters } from "@/lib/validators/menu";
import {
  filterAndSortMenuItems,
  type MenuCategoryDTO,
  type MenuItemDTO,
  type PublicOfferDTO,
  type PublicReviewDTO,
} from "@/lib/menu/filters";

export {
  filterAndSortMenuItems,
  type MenuCategoryDTO,
  type MenuItemDTO,
  type PublicOfferDTO,
  type PublicReviewDTO,
};

export async function fetchCategoriesFromDb(): Promise<{
  connected: boolean;
  categories: MenuCategoryDTO[];
}> {
  const tenant = await getActiveTenant();
  if (!tenant.connected) {
    return { connected: false, categories: [] };
  }

  const supabase = await createSupabaseServerClient();
  const [{ data: categories, error: catErr }, { data: itemCounts }] =
    await Promise.all([
      supabase
        .from("menu_categories")
        .select("id, name, slug, description, image_url, sort_order")
        .eq("restaurant_id", tenant.restaurant.id)
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("menu_items")
        .select("category_id")
        .eq("restaurant_id", tenant.restaurant.id),
    ]);

  if (catErr || !categories) {
    return { connected: true, categories: [] };
  }

  const countMap = new Map<string, number>();
  for (const row of itemCounts ?? []) {
    const cid = row.category_id as string;
    countMap.set(cid, (countMap.get(cid) ?? 0) + 1);
  }

  return {
    connected: true,
    categories: categories.map((c) => ({
      id: c.id as string,
      name: c.name as string,
      slug: c.slug as string,
      description: (c.description as string | null) ?? null,
      image_url: (c.image_url as string | null) ?? null,
      sort_order: Number(c.sort_order ?? 0),
      item_count: countMap.get(c.id as string) ?? 0,
    })),
  };
}

export async function fetchMenuItemsFromDb(
  filters: Partial<MenuQueryFilters> = {}
): Promise<{
  connected: boolean;
  items: MenuItemDTO[];
}> {
  const tenant = await getActiveTenant();
  if (!tenant.connected) {
    return { connected: false, items: [] };
  }

  const supabase = await createSupabaseServerClient();
  const { data: rows, error } = await supabase
    .from("menu_items")
    .select(
      `
      id, category_id, name, slug, description, base_price, image_url,
      dietary_type, spice_level, ingredients, allergens, allergen_verified,
      dietary_tags, calories, prep_time_minutes, is_available, is_featured,
      is_bestseller, popularity_score, serving_size,
      menu_categories!inner ( name, slug ),
      menu_item_variants ( id, name, price_delta, is_default, is_available, sort_order ),
      menu_item_addons ( id, group_name, name, price, is_veg, is_available, max_selectable )
    `
    )
    .eq("restaurant_id", tenant.restaurant.id)
    .order("popularity_score", { ascending: false });

  if (error || !rows) {
    return { connected: true, items: [] };
  }

  const mapped: MenuItemDTO[] = rows.map((row) => {
    const cat = Array.isArray(row.menu_categories)
      ? row.menu_categories[0]
      : row.menu_categories;

    const variants = (
      (row.menu_item_variants as Record<string, unknown>[] | null) ?? []
    )
      .map((v) => ({
        id: String(v.id),
        name: String(v.name),
        price_delta: Number(v.price_delta ?? 0),
        is_default: Boolean(v.is_default),
        is_available: Boolean(v.is_available),
        sort_order: Number(v.sort_order ?? 0),
      }))
      .sort((a, b) => a.sort_order - b.sort_order);

    const addons = (
      (row.menu_item_addons as Record<string, unknown>[] | null) ?? []
    ).map((a) => ({
      id: String(a.id),
      group_name: String(a.group_name),
      name: String(a.name),
      price: Number(a.price ?? 0),
      is_veg: Boolean(a.is_veg),
      is_available: Boolean(a.is_available),
      max_selectable: Number(a.max_selectable ?? 1),
    }));

    return {
      id: String(row.id),
      category_id: String(row.category_id),
      category_name: String(cat?.name ?? ""),
      category_slug: String(cat?.slug ?? ""),
      name: String(row.name),
      slug: String(row.slug),
      description: String(row.description),
      base_price: Number(row.base_price),
      image_url: (row.image_url as string | null) ?? null,
      dietary_type: row.dietary_type as DietaryType,
      spice_level: row.spice_level as SpiceLevel,
      ingredients: (row.ingredients as string[]) ?? [],
      allergens: (row.allergens as string[]) ?? [],
      allergen_verified: Boolean(row.allergen_verified),
      dietary_tags: (row.dietary_tags as string[]) ?? [],
      calories: row.calories !== null ? Number(row.calories) : null,
      prep_time_minutes: Number(row.prep_time_minutes ?? 15),
      is_available: Boolean(row.is_available),
      is_featured: Boolean(row.is_featured),
      is_bestseller: Boolean(row.is_bestseller),
      popularity_score: Number(row.popularity_score ?? 0),
      serving_size: (row.serving_size as string | null) ?? null,
      variants,
      addons,
    };
  });

  return {
    connected: true,
    items: filterAndSortMenuItems(mapped, filters),
  };
}

export async function fetchMenuItemBySlug(slug: string): Promise<{
  connected: boolean;
  item: MenuItemDTO | null;
  reviews: PublicReviewDTO[];
  related: MenuItemDTO[];
}> {
  const { connected, items } = await fetchMenuItemsFromDb();
  if (!connected) {
    return { connected: false, item: null, reviews: [], related: [] };
  }

  const item = items.find((i) => i.slug === slug) ?? null;
  if (!item) {
    return { connected: true, item: null, reviews: [], related: [] };
  }

  const tenant = await getActiveTenant();
  const supabase = await createSupabaseServerClient();
  const { data: reviews } = await supabase
    .from("reviews")
    .select(
      "id, reviewer_name, rating, food_rating, service_rating, comment, staff_reply, created_at, menu_item_id"
    )
    .eq("restaurant_id", tenant.restaurant.id)
    .eq("menu_item_id", item.id)
    .eq("is_published", true)
    .order("created_at", { ascending: false })
    .limit(10);

  // Complementary pairing: pick top available items from other categories (e.g., drinks/sides with mains)
  const related = items
    .filter(
      (other) =>
        other.id !== item.id &&
        other.is_available &&
        other.category_slug !== item.category_slug
    )
    .slice(0, 4);

  return {
    connected: true,
    item,
    reviews: (reviews as PublicReviewDTO[] | null) ?? [],
    related,
  };
}

export async function fetchPublicOffersFromDb(): Promise<{
  connected: boolean;
  offers: PublicOfferDTO[];
}> {
  const tenant = await getActiveTenant();
  if (!tenant.connected) {
    return { connected: false, offers: [] };
  }

  const supabase = await createSupabaseServerClient();
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from("coupons")
    .select(
      "id, code, title, description, discount_type, discount_value, max_discount_amount, min_order_amount, applicable_order_types, valid_until"
    )
    .eq("restaurant_id", tenant.restaurant.id)
    .eq("is_active", true)
    .eq("is_public", true)
    .or(`valid_until.is.null,valid_until.gte.${nowIso}`)
    .order("min_order_amount", { ascending: true });

  if (error || !data) {
    return { connected: true, offers: [] };
  }

  return {
    connected: true,
    offers: data.map((row) => ({
      id: String(row.id),
      code: String(row.code),
      title: String(row.title),
      description: (row.description as string | null) ?? null,
      discount_type: row.discount_type as "percentage" | "flat",
      discount_value: Number(row.discount_value),
      max_discount_amount:
        row.max_discount_amount !== null
          ? Number(row.max_discount_amount)
          : null,
      min_order_amount: Number(row.min_order_amount ?? 0),
      applicable_order_types: (row.applicable_order_types as string[]) ?? [],
      valid_until: (row.valid_until as string | null) ?? null,
    })),
  };
}

export async function fetchFeaturedReviewsFromDb(limit = 6): Promise<{
  connected: boolean;
  reviews: PublicReviewDTO[];
  averageRating: number;
  totalCount: number;
}> {
  const tenant = await getActiveTenant();
  if (!tenant.connected) {
    return { connected: false, reviews: [], averageRating: 0, totalCount: 0 };
  }

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("reviews")
    .select(
      "id, reviewer_name, rating, food_rating, service_rating, comment, staff_reply, created_at, menu_item_id"
    )
    .eq("restaurant_id", tenant.restaurant.id)
    .eq("is_published", true)
    .order("rating", { ascending: false })
    .order("created_at", { ascending: false });

  const all = (data as PublicReviewDTO[] | null) ?? [];
  const totalCount = all.length;
  const averageRating =
    totalCount > 0
      ? Number(
          (
            all.reduce((sum, r) => sum + Number(r.rating), 0) / totalCount
          ).toFixed(1)
        )
      : 0;

  return {
    connected: true,
    reviews: all.slice(0, limit),
    averageRating,
    totalCount,
  };
}
