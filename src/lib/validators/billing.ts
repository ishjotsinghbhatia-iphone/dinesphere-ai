import { z } from "zod";

export const recordPaymentSchema = z.object({
  order_id: z.string().uuid(),
  method: z.enum(["cash", "upi", "card", "netbanking"]),
  provider: z
    .enum(["cash", "manual_upi", "card_pos", "razorpay", "upi_gateway"])
    .optional(),
  amount: z.coerce.number().positive().max(1000000),
  provider_payment_id: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(250).optional().nullable(),
});

export const refundPaymentSchema = z.object({
  reason: z.string().trim().min(3).max(250),
});

export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;
