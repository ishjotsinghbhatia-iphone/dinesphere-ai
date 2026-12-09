import { describe, it, expect } from "vitest";
import { generateSyntheticDemoDataset } from "../../supabase/seed/demo-generator";
import { DEMO_RESET_DELETE_ORDER } from "@/lib/demo/seed-service";
import { rupeesToPaise } from "@/lib/billing/money";

describe("Urban Zaika Café Synthetic Data Generator", () => {
  const fixedNow = new Date("2026-12-07T14:00:00.000Z");
  const dataset = generateSyntheticDemoDataset(fixedNow);

  it("matches exact veg-only demo entity counts", () => {
    expect(dataset.categories).toHaveLength(8);
    expect(dataset.menuItems).toHaveLength(40);
    expect(dataset.customers).toHaveLength(100);
    expect(dataset.orders).toHaveLength(300);
    expect(dataset.tables).toHaveLength(20);
    expect(dataset.coupons).toHaveLength(10);
    expect(dataset.reviews).toHaveLength(50);
    expect(dataset.inventory).toHaveLength(25);
  });

  it("ensures menu integrity (100% veg/vegan, unique slugs, valid categories, INR pricing, ingredients)", () => {
    const categorySlugs = new Set(dataset.categories.map((c) => c.slug));
    const itemSlugs = new Set<string>();

    for (const item of dataset.menuItems) {
      expect(["veg", "vegan"]).toContain(item.dietary_type);
      expect(categorySlugs.has(item.category_slug)).toBe(true);
      expect(itemSlugs.has(item.slug)).toBe(false);
      itemSlugs.add(item.slug);
      expect(item.base_price).toBeGreaterThan(0);
      expect(item.ingredients.length).toBeGreaterThan(0);
    }

    // Verify iconic café items exist for AI insights & demo journeys
    expect(itemSlugs.has("peri-peri-paneer-wrap")).toBe(true);
    expect(itemSlugs.has("classic-cafe-cold-coffee")).toBe(true);
    expect(itemSlugs.has("kulhad-adrak-masala-chai")).toBe(true);
  });

  it("generates unique opaque QR tokens for all 20 tables", () => {
    const tokens = new Set(dataset.tables.map((t) => t.qr_token));
    expect(tokens.size).toBe(20);
    for (const token of tokens) {
      expect(token.length).toBeGreaterThanOrEqual(20);
    }
  });

  it("maintains exact decimal-safe GST & total invariants across all 300 orders", () => {
    for (const order of dataset.orders) {
      const expectedGrandPaise =
        rupeesToPaise(order.taxable_amount) +
        rupeesToPaise(order.cgst_amount) +
        rupeesToPaise(order.sgst_amount) +
        rupeesToPaise(order.service_charge_amount) +
        rupeesToPaise(order.delivery_fee_amount);

      expect(rupeesToPaise(order.grand_total)).toBe(expectedGrandPaise);
      expect(order.items.length).toBeGreaterThan(0);
    }

    // Confirm both historical completed orders and live KDS demo orders exist
    const completed = dataset.orders.filter((o) => o.status === "completed");
    const liveActive = dataset.orders.filter((o) =>
      ["pending", "accepted", "preparing", "ready"].includes(o.status)
    );
    expect(completed.length).toBeGreaterThan(250);
    expect(liveActive.length).toBe(4);
  });

  it("includes low-stock inventory items for Phase 8 alert demonstrations", () => {
    const lowStock = dataset.inventory.filter(
      (inv) => inv.current_stock < inv.reorder_level
    );
    expect(lowStock.length).toBeGreaterThanOrEqual(3);
  });

  it("produces deterministic output across repeated invocations", () => {
    const secondRun = generateSyntheticDemoDataset(fixedNow);
    expect(secondRun.orders[0].grand_total).toBe(dataset.orders[0].grand_total);
    expect(secondRun.customers[0].id).toBe(dataset.customers[0].id);
  });

  it("orders demo-only delete tables safely from children to parents", () => {
    const idx = (table: (typeof DEMO_RESET_DELETE_ORDER)[number]) =>
      DEMO_RESET_DELETE_ORDER.indexOf(table);

    expect(idx("order_items")).toBeLessThan(idx("orders"));
    expect(idx("invoices")).toBeLessThan(idx("orders"));
    expect(idx("payments")).toBeLessThan(idx("invoices"));
    expect(idx("ai_messages")).toBeLessThan(idx("ai_conversations"));
    expect(idx("menu_items")).toBeLessThan(idx("menu_categories"));
    expect(idx("loyalty_transactions")).toBeLessThan(idx("loyalty_accounts"));
  });
});
