import { describe, it, expect } from "vitest";
import { computeRestaurantAnalytics } from "@/lib/analytics/aggregator";
import { buildDeterministicBusinessInsights } from "@/lib/ai/business-insights";
import { generateSyntheticDemoDataset } from "../../supabase/seed/demo-generator";
import {
  adjustLoyaltySchema,
  createCouponSchema,
  createReviewSchema,
  inventoryTransactionSchema,
} from "@/lib/validators/operations";

describe("SQL Analytics Aggregator & AI Business Insights", () => {
  const dataset = generateSyntheticDemoDataset(
    new Date("2026-12-08T15:00:00.000Z")
  );

  const report = computeRestaurantAnalytics({
    orders: dataset.orders.map((o) => ({
      id: o.id,
      status: o.status,
      customer_id: o.customer_id,
      grand_total: o.grand_total,
      discount_amount: o.discount_amount,
      coupon_code: o.coupon_code,
      placed_at: o.placed_at,
      order_type: o.order_type,
    })),
    orderItems: dataset.orders.flatMap((o) =>
      o.items.map((it) => ({
        order_id: o.id,
        menu_item_id: it.menu_item_slug,
        item_name: it.item_name,
        quantity: it.quantity,
        line_total: it.line_total,
      }))
    ),
    menuCatalog: dataset.menuItems.map((m) => ({
      id: m.slug,
      name: m.name,
      category_name: m.category_slug,
      is_available: m.is_available,
    })),
    customers: dataset.customers.map((c) => ({
      id: c.id,
      segment: c.segment,
      total_orders: c.total_orders,
    })),
  });

  it("computes accurate revenue, AOV, repeat rate, product rankings, combos, and coupons", () => {
    expect(report.summary.totalRevenue).toBeGreaterThan(50000);
    expect(report.summary.completedOrders).toBeGreaterThan(250);
    expect(report.summary.averageOrderValue).toBeGreaterThan(150);
    expect(report.summary.repeatCustomerRate).toBeGreaterThan(0);

    expect(report.bestSellingProducts).toHaveLength(8);
    expect(report.leastSellingProducts).toHaveLength(5);
    expect(report.revenueByCategory.length).toBe(8);
    expect(report.popularCombinations.length).toBeGreaterThan(0);
    expect(report.couponPerformance.length).toBeGreaterThan(0);
    expect(report.dailySales.length).toBeGreaterThan(0);
    expect(report.monthlySales.length).toBeGreaterThan(0);
  });

  it("separates verified observations, actionable recommendations, and forecast disclaimers", () => {
    const insights = buildDeterministicBusinessInsights(report);

    expect(insights.verified_observations.length).toBeGreaterThanOrEqual(4);
    expect(insights.actionable_recommendations.length).toBeGreaterThanOrEqual(2);
    expect(insights.forecasts).toHaveLength(1);
    expect(insights.forecasts[0].disclaimer).toMatch(/estimate/i);

    // Every verified observation cites concrete data
    for (const obs of insights.verified_observations) {
      expect(obs.metric_cited.length).toBeGreaterThan(0);
    }
  });
});

describe("Phase 8 Operational Validators", () => {
  it("validates coupons, loyalty adjustments, stock transactions, and reviews", () => {
    expect(
      createCouponSchema.safeParse({
        code: "zaika50",
        title: "Flat ₹50 Off",
        discount_type: "flat",
        discount_value: 50,
        min_order_amount: 250,
      }).success
    ).toBe(true);

    expect(
      adjustLoyaltySchema.safeParse({
        customer_id: "00000000-0000-4000-8000-000000000001",
        points: 0,
        description: "Zero delta should fail",
      }).success
    ).toBe(false);

    expect(
      inventoryTransactionSchema.safeParse({
        inventory_item_id: "00000000-0000-4000-8000-000000000001",
        type: "wastage",
        quantity: 1.5,
        reason: "Milk spoiled",
      }).success
    ).toBe(true);

    expect(
      createReviewSchema.safeParse({
        order_id: "00000000-0000-4000-8000-000000000001",
        rating: 5,
        comment: "Fantastic Peri Peri Paneer Wrap!",
      }).success
    ).toBe(true);
  });
});
