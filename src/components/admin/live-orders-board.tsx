"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Radio, Clock, CheckCircle2, XCircle } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import { canRoleTransitionOrder } from "@/lib/auth/rbac";
import type { OrderStatus, StaffRole } from "@/types/domain";
import { formatINRCompact } from "@/lib/utils";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export interface AdminOrderRecord {
  id: string;
  order_number: string;
  order_type: string;
  status: OrderStatus;
  customer_name: string;
  customer_phone: string | null;
  grand_total: number;
  payment_status: string;
  special_instructions: string | null;
  estimated_prep_minutes: number;
  placed_at: string;
  is_demo: boolean;
  dining_tables:
    | { table_number: string; label: string | null; zone: string }
    | { table_number: string; label: string | null; zone: string }[]
    | null;
  order_items: Array<{
    id: string;
    item_name: string;
    variant_name: string | null;
    customisation_notes: string | null;
    quantity: number;
    line_total: number;
  }>;
}

const STATUS_STYLE: Record<OrderStatus, BadgeVariant> = {
  pending: "danger",
  accepted: "warning",
  preparing: "brand",
  ready: "info",
  served: "success",
  completed: "success",
  cancelled: "outline",
};

const NEXT_STEP_LABEL: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
  pending: { to: "accepted", label: "Accept Order" },
  accepted: { to: "preparing", label: "Start Preparing" },
  preparing: { to: "ready", label: "Mark Ready" },
  ready: { to: "served", label: "Mark Served" },
  served: { to: "completed", label: "Complete Order" },
};

export function LiveOrdersBoard({
  initialOrders,
  restaurantId,
  staffRole,
}: {
  initialOrders: AdminOrderRecord[];
  restaurantId: string;
  staffRole: StaffRole;
}) {
  const [orders, setOrders] = useState<AdminOrderRecord[]>(initialOrders);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [realtimeLive, setRealtimeLive] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const fetchLiveOrders = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/v1/admin/orders?scope=live");
      const json = await res.json();
      if (res.ok && Array.isArray(json.data)) {
        setOrders(json.data);
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Subscribe to Supabase Realtime Postgres Changes on public.orders
  useEffect(() => {
    if (!isSupabaseConfigured()) return;

    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel(`admin-live-orders-${restaurantId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        () => {
          void fetchLiveOrders();
        }
      )
      .subscribe((status) => {
        setRealtimeLive(status === "SUBSCRIBED");
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [restaurantId, fetchLiveOrders]);

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (typeFilter !== "all" && o.order_type !== typeFilter) return false;
      return true;
    });
  }, [orders, statusFilter, typeFilter]);

  async function transitionStatus(
    order: AdminOrderRecord,
    nextStatus: OrderStatus
  ) {
    let cancellationReason: string | undefined;
    if (nextStatus === "cancelled") {
      const input = prompt(`Cancellation reason for ${order.order_number}:`);
      if (input === null) return;
      cancellationReason = input.trim() || "Cancelled by staff";
    }

    setUpdatingId(order.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          cancellation_reason: cancellationReason,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message ?? "Status update failed");
      }

      setFeedback({
        type: "ok",
        text: `${order.order_number} moved to ${nextStatus.toUpperCase()}.`,
      });
      await fetchLiveOrders();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Could not update order.",
      });
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold text-stone-900">
              Live Orders ({orders.length})
            </h1>
            <Badge variant={realtimeLive ? "success" : "warning"}>
              <Radio className="h-3 w-3" />
              {realtimeLive ? "Realtime Active" : "Sync Ready"}
            </Badge>
          </div>
          <p className="text-sm text-stone-500">
            Accept, prepare, serve, and complete incoming orders in real time.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          loading={refreshing}
          onClick={() => void fetchLiveOrders()}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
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

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {["all", "pending", "accepted", "preparing", "ready", "served"].map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  statusFilter === st
                    ? "bg-[#1C1917] text-white"
                    : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
                }`}
              >
                {st}
              </button>
            )
          )}
        </div>

        <select
          aria-label="Filter by order type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="h-9 rounded-xl border border-stone-300 bg-white px-3 text-xs font-medium text-stone-800"
        >
          <option value="all">All Order Types</option>
          <option value="dine_in">Dine-in</option>
          <option value="takeaway">Takeaway</option>
          <option value="delivery">Delivery</option>
        </select>
      </div>

      {/* Live Order Cards */}
      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-stone-500">
            No active orders match the selected filters right now.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((order) => {
            const table = Array.isArray(order.dining_tables)
              ? order.dining_tables[0]
              : order.dining_tables;
            const nextStep = NEXT_STEP_LABEL[order.status];
            const canAdvance =
              nextStep &&
              canRoleTransitionOrder(staffRole, order.status, nextStep.to);
            const canCancel = canRoleTransitionOrder(
              staffRole,
              order.status,
              "cancelled"
            );
            const elapsedMins = Math.max(
              0,
              Math.floor(
                (Date.now() - new Date(order.placed_at).getTime()) / 60000
              )
            );

            return (
              <Card key={order.id} className="flex flex-col justify-between">
                <CardHeader className="pb-3 border-b border-stone-100">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="font-mono text-sm font-bold">
                        {order.order_number}
                      </CardTitle>
                      <p className="text-xs text-stone-500 mt-0.5">
                        {order.customer_name}
                        {table ? ` • Table ${table.table_number}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge
                        variant={STATUS_STYLE[order.status]}
                        className="capitalize"
                      >
                        {order.status}
                      </Badge>
                      <span className="inline-flex items-center gap-1 text-[11px] text-stone-500">
                        <Clock className="h-3 w-3" />
                        {elapsedMins}m ago
                      </span>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="pt-3 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-stone-500">
                      <span className="uppercase font-semibold">
                        {order.order_type.replace("_", " ")}
                      </span>
                      <span className="font-semibold text-stone-900 tabular-price text-xs">
                        {formatINRCompact(order.grand_total)} •{" "}
                        <span className="capitalize">{order.payment_status}</span>
                      </span>
                    </div>

                    <ul className="space-y-1.5 text-xs">
                      {order.order_items.map((item) => (
                        <li
                          key={item.id}
                          className="rounded-lg bg-stone-50 px-2.5 py-1.5"
                        >
                          <div className="flex justify-between font-medium text-stone-900">
                            <span>
                              {item.quantity}× {item.item_name}
                              {item.variant_name
                                ? ` (${item.variant_name})`
                                : ""}
                            </span>
                          </div>
                          {item.customisation_notes ? (
                            <p className="text-[11px] italic text-amber-800">
                              Note: {item.customisation_notes}
                            </p>
                          ) : null}
                        </li>
                      ))}
                    </ul>

                    {order.special_instructions ? (
                      <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-950">
                        <strong>Order Note:</strong> {order.special_instructions}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-stone-100">
                    {canAdvance && nextStep ? (
                      <Button
                        size="sm"
                        className="flex-1"
                        loading={updatingId === order.id}
                        onClick={() => void transitionStatus(order, nextStep.to)}
                      >
                        {nextStep.label}
                      </Button>
                    ) : null}

                    {canCancel ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={updatingId === order.id}
                        onClick={() => void transitionStatus(order, "cancelled")}
                        className="text-red-600 border-red-200 hover:bg-red-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
