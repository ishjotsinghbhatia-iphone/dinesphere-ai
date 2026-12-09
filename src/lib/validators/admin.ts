import { z } from "zod";

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z.string().trim().min(2).max(70).optional(),
  description: z.string().trim().max(300).optional().nullable(),
  image_url: z.string().trim().url().optional().nullable().or(z.literal("")),
  sort_order: z.coerce.number().int().min(0).max(999).default(0),
  is_active: z.boolean().default(true),
});

export const updateCategorySchema = createCategorySchema.partial();

const variantInputSchema = z.object({
  name: z.string().trim().min(1).max(60),
  price_delta: z.coerce.number().min(-500).max(5000).default(0),
  is_default: z.boolean().default(false),
  is_available: z.boolean().default(true),
});

const addonInputSchema = z.object({
  group_name: z.string().trim().min(1).max(50).default("Extras"),
  name: z.string().trim().min(1).max(60),
  price: z.coerce.number().min(0).max(2000),
  is_veg: z.boolean().default(true),
  is_available: z.boolean().default(true),
});

export const createMenuItemSchema = z.object({
  category_id: z.string().uuid(),
  name: z.string().trim().min(2).max(100),
  slug: z.string().trim().min(2).max(110).optional(),
  description: z.string().trim().min(5).max(500),
  base_price: z.coerce.number().min(0).max(50000),
  image_url: z.string().trim().url().optional().nullable().or(z.literal("")),
  dietary_type: z.enum(["veg", "non_veg", "egg", "vegan"]).default("veg"),
  spice_level: z
    .enum(["none", "mild", "medium", "spicy", "extra_spicy"])
    .default("mild"),
  ingredients: z.array(z.string().trim().min(1).max(60)).default([]),
  allergens: z.array(z.string().trim().min(1).max(40)).default([]),
  allergen_verified: z.boolean().default(true),
  dietary_tags: z.array(z.string().trim().min(1).max(40)).default([]),
  calories: z.coerce.number().int().min(0).max(5000).optional().nullable(),
  prep_time_minutes: z.coerce.number().int().min(1).max(180).default(15),
  is_available: z.boolean().default(true),
  is_featured: z.boolean().default(false),
  is_bestseller: z.boolean().default(false),
  serving_size: z.string().trim().max(50).optional().nullable(),
  variants: z.array(variantInputSchema).optional(),
  addons: z.array(addonInputSchema).optional(),
});

export const updateMenuItemSchema = createMenuItemSchema.partial();

export const toggleAvailabilitySchema = z.object({
  is_available: z.boolean(),
});

export const createTableSchema = z.object({
  table_number: z.string().trim().min(1).max(20),
  label: z.string().trim().max(60).optional().nullable(),
  zone: z.string().trim().min(1).max(40).default("Indoor"),
  capacity: z.coerce.number().int().min(1).max(30).default(4),
  status: z
    .enum(["available", "occupied", "billing", "reserved", "inactive"])
    .default("available"),
});

export const updateTableSchema = createTableSchema.partial().extend({
  regenerate_qr: z.boolean().optional(),
});

export const resolveTableQrSchema = z.object({
  qr_token: z.string().trim().min(12).max(128),
  guest_count: z.coerce.number().int().min(1).max(30).optional(),
});
