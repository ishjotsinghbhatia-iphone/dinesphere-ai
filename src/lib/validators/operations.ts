import { z } from "zod";

export const createCouponSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(30)
    .transform((v) => v.toUpperCase().replace(/[^A-Z0-9_-]/g, "")),
  title: z.string().trim().min(3).max(80),
  description: z.string().trim().max(250).optional().nullable(),
  discount_type: z.enum(["percentage", "flat"]),
  discount_value: z.coerce.number().positive().max(10000),
  max_discount_amount: z.coerce.number().min(0).max(50000).optional().nullable(),
  min_order_amount: z.coerce.number().min(0).max(100000).default(0),
  applicable_order_types: z
    .array(z.enum(["dine_in", "takeaway", "delivery"]))
    .min(1)
    .default(["dine_in", "takeaway", "delivery"]),
  usage_limit: z.coerce.number().int().positive().optional().nullable(),
  per_customer_limit: z.coerce.number().int().positive().default(1),
  valid_until: z.string().datetime().optional().nullable().or(z.literal("")),
  is_active: z.boolean().default(true),
  is_public: z.boolean().default(true),
});

export const updateCouponSchema = createCouponSchema.partial();

export const adjustLoyaltySchema = z.object({
  customer_id: z.string().uuid(),
  points: z.coerce.number().int().refine((v) => v !== 0, "Points cannot be zero"),
  description: z.string().trim().min(3).max(200),
});

export const createInventoryItemSchema = z.object({
  sku: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(100),
  category: z.string().trim().min(2).max(50).default("Ingredients"),
  unit: z.enum(["kg", "g", "l", "ml", "pcs"]),
  current_stock: z.coerce.number().min(0).max(100000),
  reorder_level: z.coerce.number().min(0).max(100000),
  unit_cost: z.coerce.number().min(0).max(100000).default(0),
  supplier_name: z.string().trim().max(100).optional().nullable(),
});

export const inventoryTransactionSchema = z.object({
  inventory_item_id: z.string().uuid(),
  type: z.enum(["purchase", "consumption", "wastage", "adjustment"]),
  quantity: z.coerce.number().positive().max(100000),
  reason: z.string().trim().min(2).max(200),
});

export const updateReviewSchema = z.object({
  id: z.string().uuid(),
  is_published: z.boolean().optional(),
  staff_reply: z.string().trim().max(500).optional().nullable(),
});

export const updateStaffSchema = z.object({
  id: z.string().uuid(),
  role: z.enum(["owner", "manager", "cashier", "kitchen"]).optional(),
  is_active: z.boolean().optional(),
});

export const updateSettingsSchema = z.object({
  restaurant: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      tagline: z.string().trim().max(160).optional().nullable(),
      phone: z.string().trim().max(30).optional().nullable(),
      address_line1: z.string().trim().max(150).optional().nullable(),
      city: z.string().trim().max(60).optional().nullable(),
      gstin: z.string().trim().max(25).optional().nullable(),
      fssai_number: z.string().trim().max(30).optional().nullable(),
    })
    .optional(),
  settings: z
    .object({
      tax_enabled: z.boolean().optional(),
      cgst_percent: z.coerce.number().min(0).max(50).optional(),
      sgst_percent: z.coerce.number().min(0).max(50).optional(),
      service_charge_enabled: z.boolean().optional(),
      service_charge_percent: z.coerce.number().min(0).max(25).optional(),
      dine_in_enabled: z.boolean().optional(),
      takeaway_enabled: z.boolean().optional(),
      delivery_enabled: z.boolean().optional(),
      delivery_fee: z.coerce.number().min(0).max(500).optional(),
      free_delivery_threshold: z.coerce.number().min(0).max(10000).optional(),
      loyalty_enabled: z.boolean().optional(),
      loyalty_points_per_100_inr: z.coerce.number().int().min(0).max(500).optional(),
      loyalty_point_value_inr: z.coerce.number().min(0).max(100).optional(),
      loyalty_max_redeem_percent: z.coerce.number().int().min(0).max(100).optional(),
      demo_mode_enabled: z.boolean().optional(),
      ai_assistant_enabled: z.boolean().optional(),
      whatsapp_notifications_enabled: z.boolean().optional(),
    })
    .optional(),
});

export const customerProfileUpdateSchema = z.object({
  full_name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(25).optional().nullable(),
  preferred_language: z.enum(["en", "hi", "hinglish", "pa"]).optional(),
  dietary_preferences: z.array(z.string().trim().max(40)).max(10).optional(),
  allergens: z.array(z.string().trim().max(40)).max(10).optional(),
  spice_preference: z
    .enum(["mild", "medium", "spicy", "extra_spicy"])
    .optional(),
});

export const createReviewSchema = z.object({
  order_id: z.string().uuid(),
  menu_item_id: z.string().uuid().optional().nullable(),
  rating: z.coerce.number().int().min(1).max(5),
  food_rating: z.coerce.number().int().min(1).max(5).optional(),
  service_rating: z.coerce.number().int().min(1).max(5).optional(),
  comment: z.string().trim().min(3).max(500),
});
