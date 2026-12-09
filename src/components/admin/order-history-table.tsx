"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { formatINRCompact } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export interface OrderHistoryRow {
  id: string;
  order_number: string;
  order_type: string;
  status: string;
  customer_name: string;
  grand_total: number;
  payment_status: string;
  placed_at: string;
  is_demo: boolean;
}

export function OrderHistoryTable({
  initialOrders,
}: {
  initialOrders: OrderHistoryRow[];
}) {
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [demoFilter, setDemoFilter] = useState<"all" | "live" | "demo">("all");

  const filtered = useMemo(() => {
    return initialOrders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (demoFilter === "live" && o.is_demo) return false;
      if (demoFilter === "demo" && !o.is_demo) return false;
      if (q.trim()) {
        const needle = q.toLowerCase();
        return (
          o.order_number.toLowerCase().includes(needle) ||
          o.customer_name.toLowerCase().includes(needle)
        );
      }
      return true;
    });
  }, [initialOrders, q, statusFilter, demoFilter]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-stone-900">
          Order History ({filtered.length})
        </h1>
        <p className="text-sm text-stone-500">
          Search past orders with explicit Demo vs Live transaction separation.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <Input
            type="search"
            placeholder="Search by order # or customer name..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="pl-10"
          />
        </div>

        <select
          aria-label="Filter status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-xl border border-stone-300 bg-white px-3 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <select
          aria-label="Filter demo vs live"
          value={demoFilter}
          onChange={(e) =>
            setDemoFilter(e.target.value as "all" | "live" | "demo")
          }
          className="h-10 rounded-xl border border-stone-300 bg-white px-3 text-sm"
        >
          <option value="all">All Transactions</option>
          <option value="live">Genuine Live Only</option>
          <option value="demo">Synthetic Demo Only</option>
        </select>
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase text-stone-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Order #</th>
                <th className="px-4 py-3 font-semibold">Date & Time</th>
                <th className="px-4 py-3 font-semibold">Customer</th>
                <th className="px-4 py-3 font-semibold">Type</th>
                <th className="px-4 py-3 font-semibold">Source</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.map((o) => (
                <tr key={o.id} className="hover:bg-stone-50/70">
                  <td className="px-4 py-3 font-mono font-semibold text-stone-900">
                    {o.order_number}
                  </td>
                  <td className="px-4 py-3 text-xs text-stone-500">
                    {new Date(o.placed_at).toLocaleString("en-IN")}
                  </td>
                  <td className="px-4 py-3 text-stone-800">{o.customer_name}</td>
                  <td className="px-4 py-3 capitalize text-xs text-stone-600">
                    {o.order_type.replace("_", " ")}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={o.is_demo ? "outline" : "info"}>
                      {o.is_demo ? "Demo" : "Live"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      variant={o.status === "completed" ? "success" : "danger"}
                      className="capitalize"
                    >
                      {o.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-price text-stone-900">
                    {formatINRCompact(o.grand_total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
