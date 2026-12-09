"use client";

import { useState } from "react";
import { AlertTriangle, Plus, ArrowDownUp, CheckCircle2, X } from "lucide-react";
import { formatINRCompact } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";

export interface AdminInventoryRow {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  current_stock: number;
  reorder_level: number;
  unit_cost: number;
  supplier_name: string | null;
}

export function InventoryManager({
  initialItems,
  canWrite,
  canLogWastage,
}: {
  initialItems: AdminInventoryRow[];
  canWrite: boolean;
  canLogWastage: boolean;
}) {
  const [items, setItems] = useState(initialItems);
  const [txTarget, setTxTarget] = useState<AdminInventoryRow | null>(null);
  const [txType, setTxType] = useState<"purchase" | "wastage" | "adjustment">(
    canWrite ? "purchase" : "wastage"
  );
  const [txQty, setTxQty] = useState("5");
  const [txReason, setTxReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [unit, setUnit] = useState<"kg" | "g" | "l" | "ml" | "pcs">("kg");
  const [stock, setStock] = useState("10");
  const [reorder, setReorder] = useState("5");
  const [cost, setCost] = useState("200");

  const lowStock = items.filter((i) => i.current_stock <= i.reorder_level);

  async function refresh() {
    const res = await fetch("/api/v1/admin/inventory");
    const json = await res.json();
    if (res.ok && Array.isArray(json.data)) setItems(json.data);
  }

  async function handleStockTx(e: React.FormEvent) {
    e.preventDefault();
    if (!txTarget) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/admin/inventory/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inventory_item_id: txTarget.id,
          type: txType,
          quantity: Number(txQty),
          reason: txReason.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Stock update failed");
      await refresh();
      setTxTarget(null);
      setTxReason("");
      setFeedback({ type: "ok", text: `Logged ${txType} for ${txTarget.name}.` });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Transaction failed.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/v1/admin/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sku,
          name,
          unit,
          current_stock: Number(stock),
          reorder_level: Number(reorder),
          unit_cost: Number(cost),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? "Create failed");
      await refresh();
      setAddOpen(false);
      setSku("");
      setName("");
      setFeedback({ type: "ok", text: `Added ingredient "${name}".` });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Could not add item.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-stone-900">
            Inventory, Stock Alerts & Wastage ({items.length})
          </h1>
          <p className="text-sm text-stone-500">
            Monitor ingredient levels, receive low-stock alerts, log restocks and kitchen wastage.
          </p>
        </div>
        {canWrite ? (
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Ingredient
          </Button>
        ) : null}
      </div>

      {lowStock.length > 0 ? (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0" />
          <div>
            <p className="font-bold">
              {lowStock.length} Ingredient(s) At or Below Reorder Threshold
            </p>
            <p className="text-amber-900 mt-0.5">
              {lowStock.map((i) => `${i.name} (${i.current_stock} ${i.unit})`).join(" • ")}
            </p>
          </div>
        </div>
      ) : null}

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
                <th className="px-4 py-3 font-semibold">SKU & Ingredient</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Stock / Reorder</th>
                <th className="px-4 py-3 font-semibold">Unit Cost</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                {canWrite || canLogWastage ? (
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {items.map((item) => {
                const isLow = item.current_stock <= item.reorder_level;
                return (
                  <tr key={item.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-stone-900">{item.name}</p>
                      <p className="font-mono text-[11px] text-stone-400">
                        {item.sku} {item.supplier_name ? `• ${item.supplier_name}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-stone-600">{item.category}</td>
                    <td className="px-4 py-3 font-mono text-xs font-bold">
                      {item.current_stock} / {item.reorder_level} {item.unit}
                    </td>
                    <td className="px-4 py-3 tabular-price">
                      {formatINRCompact(item.unit_cost)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={isLow ? "danger" : "success"}>
                        {isLow ? "Low Stock" : "Healthy"}
                      </Badge>
                    </td>
                    {canWrite || canLogWastage ? (
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setTxTarget(item)}
                        >
                          <ArrowDownUp className="h-3.5 w-3.5" />
                          Update
                        </Button>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Stock Transaction Modal */}
      {txTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
          onClick={() => setTxTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">
                Update Stock — {txTarget.name}
              </h2>
              <button
                type="button"
                onClick={() => setTxTarget(null)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleStockTx} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="tx-type">Movement Type</Label>
                <select
                  id="tx-type"
                  value={txType}
                  onChange={(e) =>
                    setTxType(
                      e.target.value as "purchase" | "wastage" | "adjustment"
                    )
                  }
                  className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                >
                  {canWrite ? <option value="purchase">Purchase / Restock (+)</option> : null}
                  <option value="wastage">Kitchen Wastage (-)</option>
                  {canWrite ? <option value="adjustment">Set Exact Count</option> : null}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="tx-qty">Quantity ({txTarget.unit})</Label>
                <Input
                  id="tx-qty"
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={txQty}
                  onChange={(e) => setTxQty(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="tx-reason">Reason</Label>
                <Input
                  id="tx-reason"
                  required
                  placeholder="e.g., Morning supplier delivery / spoilage"
                  value={txReason}
                  onChange={(e) => setTxReason(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setTxTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={saving}>
                  Record Movement
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Add Ingredient Modal */}
      {addOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
          onClick={() => setAddOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Add Ingredient</h2>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddItem} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="inv-sku">SKU</Label>
                  <Input id="inv-sku" required value={sku} onChange={(e) => setSku(e.target.value)} placeholder="INV-NEW-26" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="inv-unit">Unit</Label>
                  <select
                    id="inv-unit"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as typeof unit)}
                    className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                  >
                    <option value="kg">kg</option>
                    <option value="g">g</option>
                    <option value="l">l</option>
                    <option value="ml">ml</option>
                    <option value="pcs">pcs</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="inv-name">Ingredient Name</Label>
                <Input id="inv-name" required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="inv-st">Stock</Label>
                  <Input id="inv-st" type="number" step="0.1" value={stock} onChange={(e) => setStock(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="inv-ro">Reorder</Label>
                  <Input id="inv-ro" type="number" step="0.1" value={reorder} onChange={(e) => setReorder(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="inv-cost">Cost ₹</Label>
                  <Input id="inv-cost" type="number" step="0.5" value={cost} onChange={(e) => setCost(e.target.value)} />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
                <Button type="submit" loading={saving}>Add Item</Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
