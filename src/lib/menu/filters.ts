import type { DietaryType, SpiceLevel } from "@/types/domain";
import type { MenuQueryFilters } from "@/lib/validators/menu";

export interface MenuCategoryDTO {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  sort_order: number;
  item_count: number;
}

export interface MenuVariantDTO {
  id: string;
  name: string;
  price_delta: number;
  is_default: boolean;
  is_available: boolean;
  sort_order: number;
}

export interface MenuAddonDTO {
  id: string;
  group_name: string;
  name: string;
  price: number;
  is_veg: boolean;
  is_available: boolean;
  max_selectable: number;
}

export interface MenuItemDTO {
  id: string;
  category_id: string;
  category_name: string;
  category_slug: string;
  name: string;
  slug: string;
  description: string;
  base_price: number;
  image_url: string | null;
  dietary_type: DietaryType;
  spice_level: SpiceLevel;
  ingredients: string[];
  allergens: string[];
  allergen_verified: boolean;
  dietary_tags: string[];
  calories: number | null;
  prep_time_minutes: number;
  is_available: boolean;
  is_featured: boolean;
  is_bestseller: boolean;
  popularity_score: number;
  serving_size: string | null;
  variants: MenuVariantDTO[];
  addons: MenuAddonDTO[];
}

export interface PublicOfferDTO {
  id: string;
  code: string;
  title: string;
  description: string | null;
  discount_type: "percentage" | "flat";
  discount_value: number;
  max_discount_amount: number | null;
  min_order_amount: number;
  applicable_order_types: string[];
  valid_until: string | null;
}

export interface PublicReviewDTO {
  id: string;
  reviewer_name: string;
  rating: number;
  food_rating: number | null;
  service_rating: number | null;
  comment: string | null;
  staff_reply: string | null;
  created_at: string;
  menu_item_id: string | null;
}

/**
 * Pure client-safe filtering and sorting helper for menu items.
 */
export function filterAndSortMenuItems(
  items: MenuItemDTO[],
  filters: Partial<MenuQueryFilters>
): MenuItemDTO[] {
  let result = items.slice();

  if (filters.q) {
    const needle = filters.q.toLowerCase();
    result = result.filter(
      (item) =>
        item.name.toLowerCase().includes(needle) ||
        item.description.toLowerCase().includes(needle) ||
        item.category_name.toLowerCase().includes(needle) ||
        item.ingredients.some((ing) => ing.toLowerCase().includes(needle)) ||
        item.dietary_tags.some((t) => t.toLowerCase().includes(needle))
    );
  }

  if (filters.category && filters.category !== "all") {
    result = result.filter((item) => item.category_slug === filters.category);
  }

  if (filters.dietary) {
    result = result.filter((item) => item.dietary_type === filters.dietary);
  }

  if (filters.spice) {
    result = result.filter((item) => item.spice_level === filters.spice);
  }

  if (filters.maxPrice !== undefined) {
    result = result.filter((item) => item.base_price <= filters.maxPrice!);
  }

  if (filters.excludeAllergens && filters.excludeAllergens.length > 0) {
    const excluded = new Set(
      filters.excludeAllergens.map((a) => a.toLowerCase())
    );
    result = result.filter(
      (item) =>
        !item.allergens.some((allergen) =>
          excluded.has(allergen.toLowerCase())
        )
    );
  }

  if (filters.availableOnly) {
    result = result.filter((item) => item.is_available);
  }

  switch (filters.sort) {
    case "price_asc":
      result.sort((a, b) => a.base_price - b.base_price);
      break;
    case "price_desc":
      result.sort((a, b) => b.base_price - a.base_price);
      break;
    case "prep_time":
      result.sort((a, b) => a.prep_time_minutes - b.prep_time_minutes);
      break;
    case "popular":
    default:
      result.sort((a, b) => b.popularity_score - a.popularity_score);
      break;
  }

  return result;
}
