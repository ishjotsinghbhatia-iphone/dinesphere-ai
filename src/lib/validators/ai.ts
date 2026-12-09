import { z } from "zod";

export const aiChatRequestSchema = z.object({
  message: z.string().trim().min(1, "Please enter a message.").max(600),
  language_mode: z.enum(["auto", "en", "hi", "hinglish", "pa"]).default("auto"),
  conversation_id: z.string().uuid().optional().nullable(),
  cart_item_ids: z.array(z.string().uuid()).max(20).optional().default([]),
});

export type AiChatRequestInput = z.infer<typeof aiChatRequestSchema>;
