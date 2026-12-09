import { paiseToRupees, rupeesToPaise } from "@/lib/billing/money";

export interface AnalyticsOrderInput {
  id: string;
  status: string;
  customer_id: string | null;
  grand_total: number;
  discount_amount: number;
  coupon_code: string | null;
  placed_at: string;
  order_type: string;
}

export interface AnalyticsOrderItemInput {
  order_id: string;
  menu_item_id: string | null;
  item_name: string;
  quantity: number;
  line_total: number;
}

export interface AnalyticsMenuCatalogInput {
  id: string;
  name: string;
  category_name: string;
  is_available: boolean;
}

export interface AnalyticsCustomerInput {
  id: string;
  segment: string;
  total_orders: number;
}

export interface RestaurantAnalyticsReport {
  summary: {
    totalRevenue: number;
    totalOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    averageOrderValue: number;
    repeatCustomerRate: number;
    newCustomers: number;
    returningCustomers: number;
  };
  bestSellingProducts: Array<{
    item_name: string;
    category_name: string;
    units_sold: number;
    revenue: number;
  }>;
  leastSellingProducts: Array<{
    item_name: string;
    category_name: string;
    units_sold: number;
    revenue: number;
  }>;
  revenueByCategory: Array<{
    category: string;
    revenue: number;
    units: number;
  }>;
  dailySales: Array<{
    date: string;
    revenue: number;
    orders: number;
  }>;
  monthlySales: Array<{
    month: string;
    revenue: number;
    orders: number;
  }>;
  peakOrderingHours: Array<{
    hour: number;
    label: string;
    orders: number;
    revenue: number;
  }>;
  popularCombinations: Array<{
    pair: string;
    items: [string, string];
    co_occurrences: number;
  }>;
  couponPerformance: Array<{
    code: string;
    redemptions: number;
    total_discount: number;
    gross_revenue: number;
  }>;
  customerSegments: Array<{
    segment: string;
    count: number;
  }>;
}

/**
 * Pure, deterministic analytics aggregator built on decimal-safe integer-paise arithmetic.
 * Operates strictly on live PostgreSQL rows — zero fabricated metrics.
 */
export function computeRestaurantAnalytics(params: {
  orders: AnalyticsOrderInput[];
  orderItems: AnalyticsOrderItemInput[];
  menuCatalog: AnalyticsMenuCatalogInput[];
  customers: AnalyticsCustomerInput[];
}): RestaurantAnalyticsReport {
  const { orders, orderItems, menuCatalog, customers } = params;

  const completed = orders.filter((o) => o.status === "completed");
  const cancelled = orders.filter((o) => o.status === "cancelled");
  const completedIdSet = new Set(completed.map((o) => o.id));

  const totalRevenuePaise = completed.reduce(
    (sum, o) => sum + rupeesToPaise(Number(o.grand_total ?? 0)),
    0
  );
  const aovPaise =
    completed.length > 0 ? Math.round(totalRevenuePaise / completed.length) : 0;

  // Customer repeat rate
  const ordersPerCustomer = new Map<string, number>();
  for (const ord of completed) {
    if (!ord.customer_id) continue;
    ordersPerCustomer.set(
      ord.customer_id,
      (ordersPerCustomer.get(ord.customer_id) ?? 0) + 1
    );
  }
  const activeCustomers = ordersPerCustomer.size;
  let returningCustomers = 0;
  let newCustomers = 0;
  for (const count of ordersPerCustomer.values()) {
    if (count >= 2) returningCustomers++;
    else newCustomers++;
  }
  const repeatCustomerRate =
    activeCustomers > 0
      ? Number(((returningCustomers / activeCustomers) * 100).toFixed(1))
      : 0;

  // Map menu_item_id -> category_name
  const catByItemId = new Map<string, string>();
  const catByItemName = new Map<string, string>();
  for (const m of menuCatalog) {
    catByItemId.set(m.id, m.category_name);
    catByItemName.set(m.name.toLowerCase(), m.category_name);
  }

  // Product & Category aggregations + basket grouping for combo analysis
  const productStats = new Map<
    string,
    { item_name: string; category_name: string; units: number; revenuePaise: number }
  >();
  // Pre-seed catalog items so least-selling captures 0-sale items too
  for (const m of menuCatalog) {
    productStats.set(m.name, {
      item_name: m.name,
      category_name: m.category_name,
      units: 0,
      revenuePaise: 0,
    });
  }

  const categoryStats = new Map<string, { units: number; revenuePaise: number }>();
  const itemsByOrder = new Map<string, Set<string>>();

  for (const item of orderItems) {
    if (!completedIdSet.has(item.order_id)) continue;

    const catName =
      (item.menu_item_id ? catByItemId.get(item.menu_item_id) : undefined) ??
      catByItemName.get(item.item_name.toLowerCase()) ??
      "Other";

    const linePaise = rupeesToPaise(Number(item.line_total ?? 0));
    const qty = Number(item.quantity ?? 1);

    const pEntry = productStats.get(item.item_name) ?? {
      item_name: item.item_name,
      category_name: catName,
      units: 0,
      revenuePaise: 0,
    };
    pEntry.units += qty;
    pEntry.revenuePaise += linePaise;
    productStats.set(item.item_name, pEntry);

    const cEntry = categoryStats.get(catName) ?? { units: 0, revenuePaise: 0 };
    cEntry.units += qty;
    cEntry.revenuePaise += linePaise;
    categoryStats.set(catName, cEntry);

    const basket = itemsByOrder.get(item.order_id) ?? new Set<string>();
    basket.add(item.item_name);
    itemsByOrder.set(item.order_id, basket);
  }

  const allProducts = Array.from(productStats.values()).map((p) => ({
    item_name: p.item_name,
    category_name: p.category_name,
    units_sold: p.units,
    revenue: paiseToRupees(p.revenuePaise),
  }));

  const bestSellingProducts = allProducts
    .slice()
    .sort((a, b) => b.units_sold - a.units_sold || b.revenue - a.revenue)
    .slice(0, 8);

  const leastSellingProducts = allProducts
    .slice()
    .sort((a, b) => a.units_sold - b.units_sold || a.revenue - b.revenue)
    .slice(0, 5);

  const revenueByCategory = Array.from(categoryStats.entries())
    .map(([category, v]) => ({
      category,
      revenue: paiseToRupees(v.revenuePaise),
      units: v.units,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  // Daily, Monthly, Peak Hours & Coupon aggregations
  const dailyMap = new Map<string, { revenuePaise: number; orders: number }>();
  const monthlyMap = new Map<string, { revenuePaise: number; orders: number }>();
  const hourlyMap = new Map<number, { revenuePaise: number; orders: number }>();
  const couponMap = new Map<
    string,
    { redemptions: number; discountPaise: number; grossPaise: number }
  >();

  for (let h = 9; h <= 23; h++) {
    hourlyMap.set(h, { revenuePaise: 0, orders: 0 });
  }

  for (const ord of completed) {
    const dt = new Date(ord.placed_at);
    const dayKey = dt.toISOString().slice(0, 10);
    const monthKey = dt.toISOString().slice(0, 7);
    // Approximate IST hour (+5:30) cleanly without relying on host TZ
    const istMs = dt.getTime() + 330 * 60 * 1000;
    const istHour = new Date(istMs).getUTCHours();

    const grandPaise = rupeesToPaise(Number(ord.grand_total ?? 0));

    const d = dailyMap.get(dayKey) ?? { revenuePaise: 0, orders: 0 };
    d.revenuePaise += grandPaise;
    d.orders += 1;
    dailyMap.set(dayKey, d);

    const m = monthlyMap.get(monthKey) ?? { revenuePaise: 0, orders: 0 };
    m.revenuePaise += grandPaise;
    m.orders += 1;
    monthlyMap.set(monthKey, m);

    const hr = hourlyMap.get(istHour) ?? { revenuePaise: 0, orders: 0 };
    hr.revenuePaise += grandPaise;
    hr.orders += 1;
    hourlyMap.set(istHour, hr);

    if (ord.coupon_code) {
      const c = couponMap.get(ord.coupon_code) ?? {
        redemptions: 0,
        discountPaise: 0,
        grossPaise: 0,
      };
      c.redemptions += 1;
      c.discountPaise += rupeesToPaise(Number(ord.discount_amount ?? 0));
      c.grossPaise += grandPaise;
      couponMap.set(ord.coupon_code, c);
    }
  }

  const dailySales = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-30)
    .map(([date, v]) => ({
      date,
      revenue: paiseToRupees(v.revenuePaise),
      orders: v.orders,
    }));

  const monthlySales = Array.from(monthlyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({
      month,
      revenue: paiseToRupees(v.revenuePaise),
      orders: v.orders,
    }));

  const peakOrderingHours = Array.from(hourlyMap.entries())
    .sort(([a], [b]) => a - b)
    .map(([hour, v]) => ({
      hour,
      label:
        hour === 0
          ? "12 AM"
          : hour < 12
          ? `${hour} AM`
          : hour === 12
          ? "12 PM"
          : `${hour - 12} PM`,
      orders: v.orders,
      revenue: paiseToRupees(v.revenuePaise),
    }));

  // Basket co-occurrence analysis (Popular Food Combinations)
  const pairCounts = new Map<string, { items: [string, string]; count: number }>();
  for (const basket of itemsByOrder.values()) {
    const names = Array.from(basket).sort();
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        const key = `${names[i]} || ${names[j]}`;
        const cur = pairCounts.get(key) ?? {
          items: [names[i], names[j]],
          count: 0,
        };
        cur.count += 1;
        pairCounts.set(key, cur);
      }
    }
  }

  const popularCombinations = Array.from(pairCounts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)
    .map((p) => ({
      pair: `${p.items[0]} + ${p.items[1]}`,
      items: p.items,
      co_occurrences: p.count,
    }));

  const couponPerformance = Array.from(couponMap.entries())
    .map(([code, v]) => ({
      code,
      redemptions: v.redemptions,
      total_discount: paiseToRupees(v.discountPaise),
      gross_revenue: paiseToRupees(v.grossPaise),
    }))
    .sort((a, b) => b.redemptions - a.redemptions);

  const segmentCounts = new Map<string, number>();
  for (const c of customers) {
    segmentCounts.set(c.segment, (segmentCounts.get(c.segment) ?? 0) + 1);
  }
  const customerSegments = Array.from(segmentCounts.entries()).map(
    ([segment, count]) => ({ segment, count })
  );

  return {
    summary: {
      totalRevenue: paiseToRupees(totalRevenuePaise),
      totalOrders: orders.length,
      completedOrders: completed.length,
      cancelledOrders: cancelled.length,
      averageOrderValue: paiseToRupees(aovPaise),
      repeatCustomerRate,
      newCustomers,
      returningCustomers,
    },
    bestSellingProducts,
    leastSellingProducts,
    revenueByCategory,
    dailySales,
    monthlySales,
    peakOrderingHours,
    popularCombinations,
    couponPerformance,
    customerSegments,
  };
}
