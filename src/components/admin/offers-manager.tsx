"use client";

import { useState } from "react";
import { Plus, Trash2, CheckCircle2, X, Tag } from "lucide-react";
import { formatINRCompact } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";

export interface AdminCouponRow {
  id: string;
  code: string;
  title: string;
  description: string | null;
  discount_type: "percentage" | "flat";
  discount_value: number;
  max_discount_amount: number | null;
  min_order_amount: number;
  times_used: number;
  usage_limit: number | null;
  is_active: boolean;
  is_public: boolean;
}

export function OffersManager({
  initialCoupons,
  canWrite,
}: {
  initialCoupons: AdminCouponRow[];
  canWrite: boolean;
}) {
  const [coupons, setCoupons] = useState(initialCoupons);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [discountType, setDiscountType] = useState<"percentage" | "flat">("percentage");
  const [discountValue, setDiscountValue] = useState("15");
  const [maxDiscount, setMaxDiscount] = useState("150");
  const [minOrder, setMinOrder] = useState("249");

  async function refresh() {
    const res = await fetch("/api/v1/admin/coupons");
    const json = await res.json();
    if (res.ok && Array.isArray(json.data)) setCoupons(json.data);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          title,
          description: description || null,
          discount_type: discountType,
          discount_value: Number(discountValue),
          max_discount_amount:
            discountType === "percentage" && maxDiscount ? Number(maxDiscount) : null,
          min_order_amount: Number(minOrder),
          is_active: true,
          is_public: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Failed to create coupon");
      await refresh();
      setModalOpen(false);
      setCode("");
      setTitle("");
      setDescription("");
      setFeedback({ type: "ok", text: `Created coupon ${json.data.code}.` });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Could not create coupon.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(c: AdminCouponRow) {
    const res = await fetch(`/api/v1/admin/coupons/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !c.is_active }),
    });
    if (res.ok) {
      await refresh();
      setFeedback({
        type: "ok",
        text: `${c.code} ${!c.is_active ? "activated" : "paused"}.`,
      });
    }
  }

  async function handleDelete(c: AdminCouponRow) {
    if (!confirm(`Delete coupon ${c.code}?`)) return;
    const res = await fetch(`/api/v1/admin/coupons/${c.id}`, { method: "DELETE" });
    if (res.ok) {
      await refresh();
      setFeedback({ type: "ok", text: `Deleted coupon ${c.code}.` });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-stone-900">
            Offers & Coupons ({coupons.length})
          </h1>
          <p className="text-sm text-stone-500">
            Configure percentage or flat INR promotional codes and track redemptions.
          </p>
        </div>
        {canWrite ? (
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            New Coupon
          </Button>
        ) : null}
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

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase text-stone-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Code</th>
                <th className="px-4 py-3 font-semibold">Offer</th>
                <th className="px-4 py-3 font-semibold">Discount</th>
                <th className="px-4 py-3 font-semibold">Min Order</th>
                <th className="px-4 py-3 font-semibold">Redemptions</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                {canWrite ? <th className="px-4 py-3 text-right">Actions</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {coupons.map((c) => (
                <tr key={c.id} className="hover:bg-stone-50/70">
                  <td className="px-4 py-3 font-mono font-bold text-[#C2410C]">
                    <span className="inline-flex items-center gap-1">
                      <Tag className="h-3.5 w-3.5" />
                      {c.code}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-stone-900">{c.title}</p>
                    {c.description ? (
                      <p className="text-xs text-stone-500 line-clamp-1">
                        {c.description}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 font-semibold tabular-price">
                    {c.discount_type === "percentage"
                      ? `${c.discount_value}%${
                          c.max_discount_amount
                            ? ` (max ₹${c.max_discount_amount})`
                            : ""
                        }`
                      : formatINRCompact(c.discount_value)}
                  </td>
                  <td className="px-4 py-3 tabular-price">
                    {formatINRCompact(c.min_order_amount)}
                  </td>
                  <td className="px-4 py-3 tabular-price text-xs">
                    {c.times_used}
                    {c.usage_limit ? ` / ${c.usage_limit}` : ""}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={!canWrite}
                      onClick={() => void toggleActive(c)}
                      className="cursor-pointer"
                    >
                      <Badge variant={c.is_active ? "success" : "outline"}>
                        {c.is_active ? "Active" : "Paused"}
                      </Badge>
                    </button>
                  </td>
                  {canWrite ? (
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleDelete(c)}
                        className="text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Create Promo Coupon</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="cp-code">Code</Label>
                  <Input
                    id="cp-code"
                    required
                    placeholder="FESTIVE20"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="cp-type">Type</Label>
                  <select
                    id="cp-type"
                    value={discountType}
                    onChange={(e) =>
                      setDiscountType(e.target.value as "percentage" | "flat")
                    }
                    className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="flat">Flat INR (₹)</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="cp-title">Title</Label>
                <Input
                  id="cp-title"
                  required
                  placeholder="20% Off Evening Orders"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cp-desc">Description</Label>
                <Input
                  id="cp-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="cp-val">Value</Label>
                  <Input
                    id="cp-val"
                    type="number"
                    required
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="cp-max">Max Cap ₹</Label>
                  <Input
                    id="cp-max"
                    type="number"
                    disabled={discountType === "flat"}
                    value={maxDiscount}
                    onChange={(e) => setMaxDiscount(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="cp-min">Min Bill ₹</Label>
                  <Input
                    id="cp-min"
                    type="number"
                    value={minOrder}
                    onChange={(e) => setMinOrder(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" loading={saving}>
                  Create Coupon
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
