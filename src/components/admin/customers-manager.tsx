"use client";

import { useMemo, useState } from "react";
import { Search, Award, CheckCircle2, X } from "lucide-react";
import { formatINRCompact } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";

export interface AdminCustomerRow {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  preferred_language: string;
  segment: string;
  total_orders: number;
  total_spent: number;
  points_balance: number;
  loyalty_tier: string;
}

export function CustomersManager({
  initialCustomers,
  canAdjustLoyalty,
}: {
  initialCustomers: AdminCustomerRow[];
  canAdjustLoyalty: boolean;
}) {
  const [customers, setCustomers] = useState(initialCustomers);
  const [q, setQ] = useState("");
  const [segmentFilter, setSegmentFilter] = useState("all");
  const [adjustTarget, setAdjustTarget] = useState<AdminCustomerRow | null>(null);
  const [pointsDelta, setPointsDelta] = useState("50");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const filtered = useMemo(() => {
    return customers.filter((c) => {
      if (segmentFilter !== "all" && c.segment !== segmentFilter) return false;
      if (q.trim()) {
        const needle = q.toLowerCase();
        return (
          c.full_name.toLowerCase().includes(needle) ||
          (c.email ?? "").toLowerCase().includes(needle) ||
          (c.phone ?? "").toLowerCase().includes(needle)
        );
      }
      return true;
    });
  }, [customers, q, segmentFilter]);

  async function handleAdjust(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustTarget) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/admin/loyalty/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: adjustTarget.id,
          points: Number(pointsDelta),
          description: reason.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Adjustment failed");

      setCustomers((prev) =>
        prev.map((c) =>
          c.id === adjustTarget.id
            ? {
                ...c,
                points_balance: Number(json.data.points_balance),
                loyalty_tier: String(json.data.tier),
              }
            : c
        )
      );
      setAdjustTarget(null);
      setReason("");
      setFeedback({
        type: "ok",
        text: `Adjusted loyalty points for ${adjustTarget.full_name}.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Loyalty update failed.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-stone-900">
          Customers & Loyalty Management ({filtered.length})
        </h1>
        <p className="text-sm text-stone-500">
          View customer segments (VIP, Regular, New, At Risk), lifetime spend, and reward points.
        </p>
      </div>

      {feedback ? (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      ) : null}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <Input
            type="search"
            placeholder="Search by customer name, email, or phone..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="pl-10"
          />
        </div>
        <select
          aria-label="Filter segment"
          value={segmentFilter}
          onChange={(e) => setSegmentFilter(e.target.value)}
          className="h-10 rounded-xl border border-stone-300 bg-white px-3 text-sm"
        >
          <option value="all">All Segments</option>
          <option value="vip">VIP</option>
          <option value="regular">Regular</option>
          <option value="new">New</option>
          <option value="at_risk">At Risk</option>
        </select>
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase text-stone-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Guest</th>
                <th className="px-4 py-3 font-semibold">Segment</th>
                <th className="px-4 py-3 font-semibold">Orders</th>
                <th className="px-4 py-3 font-semibold">Total Spent</th>
                <th className="px-4 py-3 font-semibold">Loyalty</th>
                {canAdjustLoyalty ? <th className="px-4 py-3 text-right">Action</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-stone-50/70">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-stone-900">{c.full_name}</p>
                    <p className="text-xs text-stone-500">
                      {c.phone ?? c.email ?? "—"} • Lang: {c.preferred_language.toUpperCase()}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      variant={
                        c.segment === "vip"
                          ? "brand"
                          : c.segment === "regular"
                          ? "success"
                          : c.segment === "at_risk"
                          ? "warning"
                          : "outline"
                      }
                      className="uppercase text-[10px]"
                    >
                      {c.segment.replace("_", " ")}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 tabular-price">{c.total_orders}</td>
                  <td className="px-4 py-3 tabular-price font-semibold">
                    {formatINRCompact(c.total_spent)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-bold text-stone-900 tabular-price">
                      {c.points_balance} pts
                    </span>{" "}
                    <span className="text-xs capitalize text-stone-500">
                      ({c.loyalty_tier})
                    </span>
                  </td>
                  {canAdjustLoyalty ? (
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setAdjustTarget(c)}
                      >
                        <Award className="h-3.5 w-3.5" />
                        Points
                      </Button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {adjustTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
          onClick={() => setAdjustTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">
                Adjust Loyalty Points
              </h2>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-stone-500">
              {adjustTarget.full_name} • Current Balance:{" "}
              <strong>{adjustTarget.points_balance} pts</strong>
            </p>
            <form onSubmit={handleAdjust} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="loy-pts">Points Delta (+ to credit, - to deduct)</Label>
                <Input
                  id="loy-pts"
                  type="number"
                  required
                  value={pointsDelta}
                  onChange={(e) => setPointsDelta(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="loy-reason">Audit Reason</Label>
                <Input
                  id="loy-reason"
                  required
                  placeholder="e.g., Birthday bonus / service goodwill"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setAdjustTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={saving}>
                  Apply Points
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
