"use client";

import { useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import {
  Sparkles,
  TrendingUp,
  ShoppingBag,
  Users,
  IndianRupee,
  CheckCircle2,
  Lightbulb,
  LineChart,
} from "lucide-react";
import type { RestaurantAnalyticsReport } from "@/lib/analytics/aggregator";
import type { AiBusinessInsightsResult } from "@/lib/ai/business-insights";
import { formatINRCompact } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const PIE_COLORS = ["#C2410C", "#1C1917"];

export function AnalyticsDashboard({
  initialReport,
  initialInsights,
}: {
  initialReport: RestaurantAnalyticsReport;
  initialInsights: AiBusinessInsightsResult;
}) {
  const [report, setReport] = useState(initialReport);
  const [insights, setInsights] = useState(initialInsights);
  const [demoFilter, setDemoFilter] = useState<"all" | "live" | "demo">("all");
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [loadingFilter, setLoadingFilter] = useState(false);

  async function handleFilterChange(next: "all" | "live" | "demo") {
    setDemoFilter(next);
    setLoadingFilter(true);
    try {
      const res = await fetch(`/api/v1/admin/analytics?demo=${next}`);
      const json = await res.json();
      if (res.ok && json.data) {
        setReport(json.data);
      }
    } finally {
      setLoadingFilter(false);
    }
  }

  async function handleGenerateAiInsights() {
    setLoadingInsights(true);
    try {
      const res = await fetch("/api/v1/admin/analytics/insights", {
        method: "POST",
      });
      const json = await res.json();
      if (res.ok && json.data) {
        setInsights(json.data);
      }
    } finally {
      setLoadingInsights(false);
    }
  }

  const customerSplitData = [
    { name: "Returning Customers", value: report.summary.returningCustomers },
    { name: "New Customers", value: report.summary.newCustomers },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-stone-900">
            Sales Analytics & AI Business Insights
          </h1>
          <p className="text-sm text-stone-500">
            Real PostgreSQL aggregations with Gemini-powered operational insights.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Dataset scope"
            value={demoFilter}
            disabled={loadingFilter}
            onChange={(e) =>
              void handleFilterChange(e.target.value as "all" | "live" | "demo")
            }
            className="h-9 rounded-xl border border-stone-300 bg-white px-3 text-xs font-medium"
          >
            <option value="all">All Orders</option>
            <option value="live">Genuine Live Only</option>
            <option value="demo">Synthetic Demo Only</option>
          </select>

          <Button
            size="sm"
            loading={loadingInsights}
            onClick={() => void handleGenerateAiInsights()}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Refresh AI Insights
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Total Revenue</span>
              <IndianRupee className="h-4 w-4 text-[#C2410C]" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold tabular-price">
              {formatINRCompact(report.summary.totalRevenue)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-stone-500">
            Across {report.summary.completedOrders} completed orders
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Total Orders</span>
              <ShoppingBag className="h-4 w-4 text-[#C2410C]" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold tabular-price">
              {report.summary.totalOrders}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-stone-500">
            {report.summary.cancelledOrders} cancelled
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Average Order Value</span>
              <TrendingUp className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold tabular-price">
              {formatINRCompact(report.summary.averageOrderValue)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-stone-500">
            Decimal-safe net ticket average
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Customer Repeat Rate</span>
              <Users className="h-4 w-4 text-sky-600" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold tabular-price">
              {report.summary.repeatCustomerRate}%
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-stone-500">
            {report.summary.returningCustomers} returning •{" "}
            {report.summary.newCustomers} new
          </CardContent>
        </Card>
      </div>

      {/* AI Business Insights Section */}
      <Card className="border-orange-200 bg-gradient-to-br from-orange-50/60 via-white to-amber-50/40">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[#C2410C]" />
              <CardTitle>AI Business Insights</CardTitle>
            </div>
            <Badge variant={insights.used_fallback ? "info" : "brand"}>
              {insights.used_fallback
                ? "Verified SQL Insights Engine"
                : "Google Gemini Grounded Insights"}
            </Badge>
          </div>
          <CardDescription>
            Strictly separates verified PostgreSQL observations from AI suggestions and directional forecasts.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 lg:grid-cols-3">
          {/* Verified Facts */}
          <div className="space-y-2.5">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800">
              <CheckCircle2 className="h-4 w-4" />
              Verified Observations
            </p>
            {insights.verified_observations.map((obs, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-emerald-200/80 bg-white p-3.5 space-y-1 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-stone-900">{obs.title}</p>
                  <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                    {obs.metric_cited}
                  </span>
                </div>
                <p className="text-xs text-stone-600 leading-relaxed">
                  {obs.detail}
                </p>
              </div>
            ))}
          </div>

          {/* Recommendations */}
          <div className="space-y-2.5">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#C2410C]">
              <Lightbulb className="h-4 w-4" />
              Actionable Recommendations
            </p>
            {insights.actionable_recommendations.map((rec, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-orange-200/80 bg-white p-3.5 space-y-1 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-stone-900">{rec.title}</p>
                  <Badge
                    variant={rec.priority === "high" ? "brand" : "outline"}
                    className="uppercase text-[10px]"
                  >
                    {rec.priority}
                  </Badge>
                </div>
                <p className="text-xs text-stone-600 leading-relaxed">
                  {rec.action}
                </p>
              </div>
            ))}
          </div>

          {/* Forecasts */}
          <div className="space-y-2.5">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-800">
              <LineChart className="h-4 w-4" />
              Directional Forecasts (Estimates)
            </p>
            {insights.forecasts.map((fc, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-sky-200/80 bg-white p-3.5 space-y-1.5 shadow-2xs"
              >
                <p className="text-xs font-bold text-stone-900">{fc.title}</p>
                <p className="text-xs text-stone-700 leading-relaxed">
                  {fc.estimate}
                </p>
                <p className="text-[10px] italic text-stone-500">
                  Note: {fc.disclaimer}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Charts Row 1: Daily Sales & Peak Ordering Hours */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Daily Revenue Trend (Last 30 Days)</CardTitle>
            <CardDescription>Completed order revenue in INR (₹)</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={report.dailySales}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(v) => String(v).slice(5)} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip formatter={(val: number) => formatINRCompact(val)} />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#C2410C"
                  fill="#FFEDD5"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Peak Ordering Hours (IST)</CardTitle>
            <CardDescription>Order volume across café operating hours</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.peakOrderingHours}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="orders" fill="#1C1917" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 2: Revenue by Category & Customer Mix */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle className="text-base">Revenue by Menu Category</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.revenueByCategory}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 10 }}
                  tickFormatter={(v) => String(v).split(" ")[0]}
                />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip formatter={(val: number) => formatINRCompact(val)} />
                <Bar dataKey="revenue" fill="#EA580C" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-base">New vs Returning Guests</CardTitle>
          </CardHeader>
          <CardContent className="h-72 flex flex-col items-center justify-center">
            <ResponsiveContainer width="100%" height={190}>
              <PieChart>
                <Pie
                  data={customerSplitData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={45}
                  outerRadius={75}
                  paddingAngle={4}
                >
                  {customerSplitData.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex gap-4 text-xs mt-2">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#C2410C]" />
                Returning ({report.summary.returningCustomers})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#1C1917]" />
                New ({report.summary.newCustomers})
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Product Rankings, Combos & Coupons */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Best-Selling Dishes</CardTitle>
          </CardHeader>
          <CardContent>
            <table className="w-full text-xs">
              <thead className="border-b border-stone-200 text-stone-500">
                <tr>
                  <th className="py-2 text-left">Dish</th>
                  <th className="py-2 text-right">Units</th>
                  <th className="py-2 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {report.bestSellingProducts.map((p) => (
                  <tr key={p.item_name}>
                    <td className="py-2 font-medium text-stone-900">
                      {p.item_name}
                    </td>
                    <td className="py-2 text-right tabular-price">
                      {p.units_sold}
                    </td>
                    <td className="py-2 text-right font-semibold tabular-price">
                      {formatINRCompact(p.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Popular Food Combinations</CardTitle>
            <CardDescription>Items frequently ordered together in the same basket</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {report.popularCombinations.length === 0 ? (
              <p className="text-xs text-stone-500">Not enough multi-item orders yet.</p>
            ) : (
              report.popularCombinations.map((combo) => (
                <div
                  key={combo.pair}
                  className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs"
                >
                  <span className="font-semibold text-stone-800">
                    {combo.pair}
                  </span>
                  <Badge variant="brand">{combo.co_occurrences}× paired</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Least Sellers & Coupon ROI */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Least-Selling Dishes</CardTitle>
          </CardHeader>
          <CardContent>
            <table className="w-full text-xs">
              <thead className="border-b border-stone-200 text-stone-500">
                <tr>
                  <th className="py-2 text-left">Dish</th>
                  <th className="py-2 text-right">Units</th>
                  <th className="py-2 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {report.leastSellingProducts.map((p) => (
                  <tr key={p.item_name}>
                    <td className="py-2 font-medium text-stone-900">
                      {p.item_name}
                    </td>
                    <td className="py-2 text-right tabular-price">
                      {p.units_sold}
                    </td>
                    <td className="py-2 text-right tabular-price text-stone-600">
                      {formatINRCompact(p.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Coupon Performance</CardTitle>
          </CardHeader>
          <CardContent>
            <table className="w-full text-xs">
              <thead className="border-b border-stone-200 text-stone-500">
                <tr>
                  <th className="py-2 text-left">Code</th>
                  <th className="py-2 text-right">Uses</th>
                  <th className="py-2 text-right">Discount</th>
                  <th className="py-2 text-right">Order Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {report.couponPerformance.map((c) => (
                  <tr key={c.code}>
                    <td className="py-2 font-mono font-bold text-stone-900">
                      {c.code}
                    </td>
                    <td className="py-2 text-right tabular-price">
                      {c.redemptions}
                    </td>
                    <td className="py-2 text-right tabular-price text-amber-700">
                      {formatINRCompact(c.total_discount)}
                    </td>
                    <td className="py-2 text-right font-semibold tabular-price">
                      {formatINRCompact(c.gross_revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
