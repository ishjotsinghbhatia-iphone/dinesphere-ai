import { z } from "zod";

export const cartLineInputSchema = z.object({
  menu_item_id: z.string().uuid(),
  variant_id: z.string().uuid().nullable().optional(),
  addon_ids: z.array(z.string().uuid()).max(20).default([]),
  quantity: z.coerce.number().int().min(1).max(25),
  customisation_notes: z.string().trim().max(200).optional().nullable(),
});

export const deliveryAddressSchema = z.object({
  address_line1: z.string().trim().min(5).max(160),
  address_line2: z.string().trim().max(120).optional().nullable(),
  landmark: z.string().trim().max(100).optional().nullable(),
  city: z.string().trim().min(2).max(60),
  postal_code: z.string().trim().regex(/^[0-9]{6}$/, "Enter a valid 6-digit PIN code"),
});

export const pricingPreviewSchema = z.object({
  order_type: z.enum(["dine_in", "takeaway", "delivery"]),
  items: z.array(cartLineInputSchema).min(1).max(40),
  coupon_code: z.string().trim().max(40).optional().nullable(),
  redeem_points: z.coerce.number().int().min(0).max(100000).default(0),
});

export const couponValidateSchema = z.object({
  code: z.string().trim().min(2).max(40),
  order_type: z.enum(["dine_in", "takeaway", "delivery"]),
  subtotal: z.coerce.number().min(0).max(1000000),
});

export const createOrderSchema = z
  .object({
    order_type: z.enum(["dine_in", "takeaway", "delivery"]),
    customer_name: z.string().trim().min(2).max(80),
    customer_phone: z
      .string()
      .trim()
      .regex(/^[+\d\s-]{8,18}$/, "Enter a valid phone number")
      .optional()
      .nullable()
      .or(z.literal("")),
    items: z.array(cartLineInputSchema).min(1).max(40),
    coupon_code: z.string().trim().max(40).optional().nullable(),
    redeem_points: z.coerce.number().int().min(0).max(100000).default(0),
    special_instructions: z.string().trim().max(300).optional().nullable(),
    delivery_address: deliveryAddressSchema.optional().nullable(),
    idempotency_key: z.string().trim().min(8).max(120),
  })
  .superRefine((data, ctx) => {
    if (data.order_type === "delivery" && !data.delivery_address) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["delivery_address"],
        message: "Delivery address is required for delivery orders.",
      });
    }
  });

export const updateOrderStatusSchema = z.object({
  status: z.enum([
    "pending",
    "accepted",
    "preparing",
    "ready",
    "served",
    "completed",
    "cancelled",
  ]),
  note: z.string().trim().max(250).optional().nullable(),
  cancellation_reason: z.string().trim().max(250).optional().nullable(),
});

export type CartLineInput = z.infer<typeof cartLineInputSchema>;
export type CreateOrderInput = z.infer<typeof createOrderSchema>;
