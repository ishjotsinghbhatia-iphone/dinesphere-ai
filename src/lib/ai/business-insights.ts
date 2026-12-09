import { GoogleGenAI, Type } from "@google/genai";
import { getServerEnv } from "@/lib/env";
import type { RestaurantAnalyticsReport } from "@/lib/analytics/aggregator";

export interface AiBusinessInsightsResult {
  verified_observations: Array<{
    title: string;
    detail: string;
    metric_cited: string;
  }>;
  actionable_recommendations: Array<{
    title: string;
    action: string;
    priority: "high" | "medium" | "low";
  }>;
  forecasts: Array<{
    title: string;
    estimate: string;
    disclaimer: string;
  }>;
  used_fallback: boolean;
  generated_at: string;
}

/**
 * Deterministic SQL-grounded insights generator used when Gemini is unavailable
 * or GEMINI_API_KEY is not configured. Strictly separates verified facts from suggestions.
 */
export function buildDeterministicBusinessInsights(
  report: RestaurantAnalyticsReport
): AiBusinessInsightsResult {
  const observations: AiBusinessInsightsResult["verified_observations"] = [];
  const recommendations: AiBusinessInsightsResult["actionable_recommendations"] = [];
  const forecasts: AiBusinessInsightsResult["forecasts"] = [];

  const topProduct = report.bestSellingProducts[0];
  if (topProduct) {
    observations.push({
      title: "Top Performing Menu Dish",
      detail: `${topProduct.item_name} leads your sales with ${topProduct.units_sold} units sold generating ₹${topProduct.revenue.toFixed(
        2
      )}.`,
      metric_cited: `${topProduct.units_sold} units • ₹${topProduct.revenue.toFixed(0)}`,
    });
  }

  const topCombo = report.popularCombinations[0];
  if (topCombo) {
    observations.push({
      title: "Most Frequent Basket Pairing",
      detail: `${topCombo.items[0]} and ${topCombo.items[1]} were ordered together in ${topCombo.co_occurrences} completed orders.`,
      metric_cited: `${topCombo.co_occurrences} co-orders`,
    });
    recommendations.push({
      title: "Launch a High-Margin Combo Offer",
      action: `Create a bundled café combo pairing ${topCombo.items[0]} + ${topCombo.items[1]} at a 8–10% bundle incentive to lift average order value.`,
      priority: "high",
    });
  }

  // Compare afternoon (15-17) vs evening (18-21) sales
  const afternoonOrders = report.peakOrderingHours
    .filter((h) => h.hour >= 15 && h.hour <= 17)
    .reduce((s, h) => s + h.orders, 0);
  const eveningOrders = report.peakOrderingHours
    .filter((h) => h.hour >= 18 && h.hour <= 21)
    .reduce((s, h) => s + h.orders, 0);

  if (eveningOrders > afternoonOrders) {
    observations.push({
      title: "Afternoon Lull vs Evening Rush",
      detail: `Afternoon orders (3 PM–5 PM: ${afternoonOrders} orders) are significantly lower than evening peak volume (6 PM–9 PM: ${eveningOrders} orders).`,
      metric_cited: `${afternoonOrders} afternoon vs ${eveningOrders} evening`,
    });
    recommendations.push({
      title: "Promote Afternoon Happy-Hour Offers",
      action:
        "Highlight coupons like LUNCH10 or CHAI50 between 3 PM and 5:30 PM to smooth kitchen load and capture remote-working café guests.",
      priority: "high",
    });
  }

  const leastProduct = report.leastSellingProducts[0];
  if (leastProduct) {
    observations.push({
      title: "Slowest Moving Menu Item",
      detail: `${leastProduct.item_name} (${leastProduct.category_name}) recorded only ${leastProduct.units_sold} unit(s) sold across the tracked period.`,
      metric_cited: `${leastProduct.units_sold} units`,
    });
    recommendations.push({
      title: "Review Slow-Mover Pricing or Placement",
      action: `Feature ${leastProduct.item_name} in Zaika AI pairings or review recipe/prep cost if demand stays low over the next 30 days.`,
      priority: "medium",
    });
  }

  observations.push({
    title: "Customer Retention & Basket Value",
    detail: `Repeat customer rate stands at ${report.summary.repeatCustomerRate}% (${report.summary.returningCustomers} returning vs ${report.summary.newCustomers} one-time guests) with an AOV of ₹${report.summary.averageOrderValue.toFixed(
      2
    )}.`,
    metric_cited: `${report.summary.repeatCustomerRate}% repeat • ₹${report.summary.averageOrderValue.toFixed(0)} AOV`,
  });

  const dailyAvg =
    report.dailySales.length > 0
      ? report.dailySales.reduce((s, d) => s + d.revenue, 0) /
        report.dailySales.length
      : 0;
  forecasts.push({
    title: "Projected 30-Day Run-Rate Estimate",
    estimate: `At the recent daily average of ₹${dailyAvg.toFixed(
      0
    )}/day, next 30-day revenue is estimated near ₹${Math.round(
      dailyAvg * 30
    ).toLocaleString("en-IN")}.`,
    disclaimer:
      "Directional estimate based on historical daily averages — actual results vary with seasonality and promotions.",
  });

  return {
    verified_observations: observations,
    actionable_recommendations: recommendations,
    forecasts,
    used_fallback: true,
    generated_at: new Date().toISOString(),
  };
}

/**
 * Generates AI Business Insights via Google Gemini grounded exclusively in
 * real SQL-aggregated analytics. Strictly distinguishes facts from forecasts.
 */
export async function generateAiBusinessInsights(
  restaurantName: string,
  report: RestaurantAnalyticsReport
): Promise<AiBusinessInsightsResult> {
  const { geminiApiKey, geminiModel } = getServerEnv();
  if (!geminiApiKey || geminiApiKey.includes("your-google-gemini-api-key")) {
    return buildDeterministicBusinessInsights(report);
  }

  const compactMetrics = {
    summary: report.summary,
    top_5_items: report.bestSellingProducts.slice(0, 5),
    bottom_5_items: report.leastSellingProducts.slice(0, 5),
    categories: report.revenueByCategory,
    popular_combos: report.popularCombinations.slice(0, 5),
    hourly_volume: report.peakOrderingHours,
    coupons: report.couponPerformance.slice(0, 5),
  };

  const prompt = `Analyze these VERIFIED PostgreSQL business metrics for ${restaurantName} (currency INR ₹):
${JSON.stringify(compactMetrics)}

RULES:
1. NEVER invent or fabricate any numbers, dish names, or percentages not present in the JSON above.
2. Put strictly factual findings backed by exact metrics inside verified_observations.
3. Put strategic suggestions (combos, happy hour offers, menu engineering) inside actionable_recommendations.
4. Put directional estimates inside forecasts and explicitly include a clear disclaimer that it is an estimate, not a guaranteed outcome.`;

  try {
    const ai = new GoogleGenAI({ apiKey: geminiApiKey });
    const response = await ai.models.generateContent({
      model: geminiModel,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        temperature: 0.3,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            verified_observations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  detail: { type: Type.STRING },
                  metric_cited: { type: Type.STRING },
                },
                required: ["title", "detail", "metric_cited"],
              },
            },
            actionable_recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  action: { type: Type.STRING },
                  priority: { type: Type.STRING, enum: ["high", "medium", "low"] },
                },
                required: ["title", "action", "priority"],
              },
            },
            forecasts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  estimate: { type: Type.STRING },
                  disclaimer: { type: Type.STRING },
                },
                required: ["title", "estimate", "disclaimer"],
              },
            },
          },
          required: [
            "verified_observations",
            "actionable_recommendations",
            "forecasts",
          ],
        },
      },
    });

    if (!response.text) throw new Error("Empty Gemini insights response");
    const parsed = JSON.parse(response.text) as Omit<
      AiBusinessInsightsResult,
      "used_fallback" | "generated_at"
    >;

    return {
      ...parsed,
      used_fallback: false,
      generated_at: new Date().toISOString(),
    };
  } catch {
    return buildDeterministicBusinessInsights(report);
  }
}
