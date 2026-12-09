import { describe, it, expect } from "vitest";
import {
  createCategorySchema,
  createMenuItemSchema,
  createTableSchema,
  resolveTableQrSchema,
  slugify,
  toggleAvailabilitySchema,
} from "@/lib/validators/admin";
import {
  buildTableQrToken,
  buildTableQrUrl,
  generateTableQrPngDataUrl,
  generateTableQrSvg,
} from "@/lib/qr/generator";

describe("Admin Validators & Slugifier", () => {
  it("slugifies Indian café dish and category names cleanly", () => {
    expect(slugify("Small Plates & Chaat!")).toBe("small-plates-chaat");
    expect(slugify("  Peri Peri Paneer Wrap  ")).toBe("peri-peri-paneer-wrap");
  });

  it("validates category, menu item, availability, table, and QR payloads", () => {
    expect(
      createCategorySchema.safeParse({
        name: "Monsoon Specials",
        sort_order: 9,
      }).success
    ).toBe(true);

    expect(
      createMenuItemSchema.safeParse({
        category_id: "00000000-0000-4000-8000-000000000001",
        name: "Tandoori Paneer Wrap",
        description: "Smoky paneer wrapped in lachha paratha.",
        base_price: 229,
        dietary_type: "veg",
        spice_level: "spicy",
        ingredients: ["Paneer", "Paratha"],
        allergens: ["dairy", "gluten"],
      }).success
    ).toBe(true);

    expect(
      createMenuItemSchema.safeParse({
        category_id: "not-a-uuid",
        name: "X",
        description: "Too short",
        base_price: -10,
      }).success
    ).toBe(false);

    expect(toggleAvailabilitySchema.safeParse({ is_available: false }).success).toBe(true);
    expect(createTableSchema.safeParse({ table_number: "T-21", capacity: 6 }).success).toBe(true);
    expect(resolveTableQrSchema.safeParse({ qr_token: "short" }).success).toBe(false);
    expect(
      resolveTableQrSchema.safeParse({ qr_token: "uzc_t01_abcdef1234567890" }).success
    ).toBe(true);
  });
});

describe("Dynamic Table QR Code Generator", () => {
  it("generates unique high-entropy opaque QR tokens and table URLs", () => {
    const t1 = buildTableQrToken("T-04");
    const t2 = buildTableQrToken("T-04");
    expect(t1).not.toBe(t2);
    expect(t1.startsWith("uzc_t04_")).toBe(true);
    expect(t1.length).toBeGreaterThanOrEqual(24);

    const url = buildTableQrUrl(t1, "https://urbanzaika.example.com/");
    expect(url).toBe(`https://urbanzaika.example.com/t/${encodeURIComponent(t1)}`);
  });

  it("renders valid SVG XML and PNG base64 QR codes", async () => {
    const url = buildTableQrUrl("uzc_t01_testtoken123456", "http://localhost:3000");
    const svg = await generateTableQrSvg(url);
    expect(svg).toContain("<svg");
    expect(svg).toContain("</svg>");

    const png = await generateTableQrPngDataUrl(url);
    expect(png.startsWith("data:image/png;base64,")).toBe(true);
  });
});
