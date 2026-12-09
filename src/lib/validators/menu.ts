import { z } from "zod";

export const menuQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  category: z.string().trim().max(80).optional(),
  dietary: z.enum(["veg", "non_veg", "egg", "vegan"]).optional(),
  spice: z.enum(["none", "mild", "medium", "spicy", "extra_spicy"]).optional(),
  maxPrice: z.coerce.number().positive().max(10000).optional(),
  excludeAllergens: z
    .string()
    .transform((v) =>
      v
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    )
    .optional(),
  availableOnly: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  sort: z
    .enum(["popular", "price_asc", "price_desc", "prep_time"])
    .default("popular"),
});

export type MenuQueryFilters = z.infer<typeof menuQuerySchema>;
