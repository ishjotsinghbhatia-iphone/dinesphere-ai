"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  ArrowLeft,
  Loader2,
  AlertTriangle,
  Radio,
  ChefHat,
  XCircle,
  RefreshCw,
  FileText,
  Download,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import { getOrderProgressSteps } from "@/lib/orders/tracking";
import type { KdsItemStatus, OrderStatus, OrderType } from "@/types/domain";
import { formatINR } from "@/lib/utils";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface OrderDetailData {
  id: string;
  order_number: string;
  order_type: OrderType;
  status: OrderStatus;
  customer_name: string;
  subtotal: number;
  discount_amount: number;
  loyalty_discount_amount?: number;
  coupon_code: string | null;
  cgst_amount: number;
  sgst_amount: number;
  service_charge_amount: number;
  delivery_fee_amount: number;
  grand_total: number;
  payment_status: string;
  estimated_prep_minutes: number;
  placed_at: string;
  special_instructions: string | null;
  cancellation_reason: string | null;
  dining_tables:
    | { table_number: string; zone: string }
    | { table_number: string; zone: string }[]
    | null;
  order_items: Array<{
    id: string;
    item_name: string;
    variant_name: string | null;
    quantity: number;
    unit_price: number;
    line_total: number;
    customisation_notes: string | null;
    kds_status: KdsItemStatus;
  }>;
  order_status_history?: Array<{
    id: string;
    from_status: string | null;
    to_status: string;
    note: string | null;
    created_at: string;
  }>;
  invoices:
    | Array<{ id: string; invoice_number: string }>
    | { id: string; invoice_number: string }
    | null;
}

const ITEM_KDS_BADGE: Record<KdsItemStatus, { label: string; variant: BadgeVariant }> = {
  queued: { label: "In Queue", variant: "outline" },
  preparing: { label: "Cooking", variant: "brand" },
  ready: { label: "Ready", variant: "success" },
  served: { label: "Served", variant: "success" },
};

export function LiveOrderTracker({ orderId }: { orderId: string }) {
  const [order, setOrder] = useState<OrderDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [realtimeLive, setRealtimeLive] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const loadOrder = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/orders/${orderId}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.data) {
        setError(json?.error?.message ?? "Order not found.");
      } else {
        setOrder(json.data);
        setError(null);
      }
    } catch {
      setError("Failed to load live order details.");
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  // Subscribe to Supabase Realtime for instant status & kitchen prep updates
  useEffect(() => {
    if (!isSupabaseConfigured()) return;

    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel(`customer-order-${orderId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "orders",
          filter: `id=eq.${orderId}`,
        },
        () => {
          void loadOrder();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "order_items",
          filter: `order_id=eq.${orderId}`,
        },
        () => {
          void loadOrder();
        }
      )
      .subscribe((status) => {
        setRealtimeLive(status === "SUBSCRIBED");
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [orderId, loadOrder]);

  // Gentle 20s polling fallback for guests / networks where WebSocket is throttled
  useEffect(() => {
    if (!order || order.status === "completed" || order.status === "cancelled") {
      return;
    }
    const timer = setInterval(() => {
      void loadOrder();
    }, 20000);
    return () => clearInterval(timer);
  }, [order, loadOrder]);

  async function handleCancelOrder() {
    if (!order || order.status !== "pending") return;
    if (!confirm(`Cancel order ${order.order_number}?`)) return;

    setCancelling(true);
    try {
      const res = await fetch(`/api/v1/orders/${order.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Cancelled by customer" }),
      });
      if (res.ok) {
        await loadOrder();
      } else {
        const json = await res.json();
        alert(json?.error?.message ?? "Unable to cancel order.");
      }
    } finally {
      setCancelling(false);
    }
  }

  const steps = useMemo(
    () =>
      order ? getOrderProgressSteps(order.order_type, order.status) : [],
    [order]
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 gap-2 text-sm text-stone-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading live order tracker...
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-lg px-4 py-14">
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-6 text-center space-y-3">
            <AlertTriangle className="h-8 w-8 text-red-600 mx-auto" />
            <p className="text-sm font-semibold text-red-800">
              {error ?? "Order unavailable"}
            </p>
            <Link
              href="/menu"
              className="text-xs font-semibold text-[#C2410C] underline"
            >
              Return to Menu
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const table = Array.isArray(order.dining_tables)
    ? order.dining_tables[0]
    : order.dining_tables;
  const invoice = Array.isArray(order.invoices)
    ? order.invoices[0]
    : order.invoices;
  const isTerminal =
    order.status === "completed" || order.status === "cancelled";

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/orders"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-900"
        >
          <ArrowLeft className="h-4 w-4" />
          All Your Orders
        </Link>

        <div className="flex items-center gap-2">
          {!isTerminal ? (
            <Badge variant={realtimeLive ? "success" : "info"}>
              <Radio className="h-3 w-3" />
              {realtimeLive ? "Live Tracking" : "Auto-Updating"}
            </Badge>
          ) : null}
          <button
            type="button"
            onClick={() => void loadOrder()}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            Refresh
          </button>
        </div>
      </div>

      {/* Live Status Hero */}
      <Card
        className={
          order.status === "cancelled"
            ? "border-red-200 bg-red-50/60"
            : order.status === "completed"
            ? "border-emerald-200 bg-emerald-50/50"
            : "border-orange-200 bg-orange-50/40"
        }
      >
        <CardContent className="p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            {order.status === "cancelled" ? (
              <XCircle className="h-7 w-7 text-red-600 shrink-0 mt-0.5" />
            ) : order.status === "preparing" ? (
              <ChefHat className="h-7 w-7 text-[#C2410C] shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="h-7 w-7 text-emerald-600 shrink-0 mt-0.5" />
            )}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                {order.order_type.replace("_", " ")}
                {table ? ` • Table ${table.table_number}` : ""}
              </p>
              <h1 className="font-display text-2xl font-extrabold text-stone-900">
                {order.order_number}
              </h1>
              {order.status === "cancelled" && order.cancellation_reason ? (
                <p className="text-xs text-red-700 mt-1">
                  Reason: {order.cancellation_reason}
                </p>
              ) : !isTerminal ? (
                <p className="text-xs text-stone-600 mt-0.5">
                  Estimated prep time: ~{order.estimated_prep_minutes} mins
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge
              variant={
                order.status === "cancelled"
                  ? "danger"
                  : order.status === "completed" || order.status === "ready"
                  ? "success"
                  : "brand"
              }
              className="capitalize text-sm px-3.5 py-1"
            >
              <Clock className="h-3.5 w-3.5" />
              {order.status}
            </Badge>

            {order.status === "pending" ? (
              <Button
                size="sm"
                variant="outline"
                loading={cancelling}
                onClick={() => void handleCancelOrder()}
                className="border-red-200 text-red-600 hover:bg-red-50"
              >
                Cancel
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* Step-by-Step Progress Tracker */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Live Preparation Progress</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="space-y-4">
            {steps.map((step, idx) => (
              <li key={step.key} className="flex items-start gap-3">
                <div className="flex flex-col items-center">
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                      step.key === "cancelled"
                        ? "bg-red-600 text-white"
                        : step.state === "completed"
                        ? "bg-emerald-600 text-white"
                        : step.state === "current"
                        ? "bg-[#C2410C] text-white ring-4 ring-orange-100"
                        : "bg-stone-200 text-stone-500"
                    }`}
                  >
                    {step.state === "completed" ? "✓" : idx + 1}
                  </span>
                  {idx < steps.length - 1 ? (
                    <span
                      className={`mt-1 h-6 w-0.5 ${
                        step.state === "completed"
                          ? "bg-emerald-500"
                          : "bg-stone-200"
                      }`}
                    />
                  ) : null}
                </div>
                <div className="pt-0.5">
                  <p
                    className={`text-sm font-bold ${
                      step.state === "upcoming"
                        ? "text-stone-400"
                        : "text-stone-900"
                    }`}
                  >
                    {step.label}
                  </p>
                  <p className="text-xs text-stone-500">{step.description}</p>
                </div>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      {/* Itemized Kitchen Status & Bill */}
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
            <span>Dishes & Bill Breakdown</span>
            {invoice?.id ? (
              <div className="flex items-center gap-2">
                <Link
                  href={`/invoices/${invoice.id}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  <FileText className="h-3.5 w-3.5 text-[#C2410C]" />
                  Receipt
                </Link>
                <a
                  href={`/api/v1/invoices/${invoice.id}/pdf`}
                  download={`${invoice.invoice_number}.pdf`}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#C2410C] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#9A3412]"
                >
                  <Download className="h-3.5 w-3.5" />
                  PDF
                </a>
              </div>
            ) : null}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="divide-y divide-stone-100">
            {order.order_items.map((item) => {
              const kdsMeta =
                ITEM_KDS_BADGE[item.kds_status] ?? ITEM_KDS_BADGE.queued;
              return (
                <div
                  key={item.id}
                  className="py-3 flex items-start justify-between gap-3 text-sm"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-stone-900">
                        {item.quantity}× {item.item_name}
                        {item.variant_name ? ` (${item.variant_name})` : ""}
                      </p>
                      <Badge variant={kdsMeta.variant}>{kdsMeta.label}</Badge>
                    </div>
                    {item.customisation_notes ? (
                      <p className="text-xs italic text-amber-800">
                        &ldquo;{item.customisation_notes}&rdquo;
                      </p>
                    ) : null}
                  </div>
                  <span className="tabular-price font-semibold text-stone-900">
                    {formatINR(item.line_total)}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="border-t border-stone-200 pt-3 space-y-1.5 text-xs text-stone-600">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span className="tabular-price">{formatINR(order.subtotal)}</span>
            </div>
            {order.discount_amount > 0 ? (
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>
                  Coupon {order.coupon_code ? `(${order.coupon_code})` : ""}
                </span>
                <span className="tabular-price">
                  -{formatINR(order.discount_amount)}
                </span>
              </div>
            ) : null}
            <div className="flex justify-between">
              <span>CGST + SGST</span>
              <span className="tabular-price">
                {formatINR(order.cgst_amount + order.sgst_amount)}
              </span>
            </div>
            {order.service_charge_amount > 0 ? (
              <div className="flex justify-between">
                <span>Service Charge</span>
                <span className="tabular-price">
                  {formatINR(order.service_charge_amount)}
                </span>
              </div>
            ) : null}
            {order.delivery_fee_amount > 0 ? (
              <div className="flex justify-between">
                <span>Delivery Fee</span>
                <span className="tabular-price">
                  {formatINR(order.delivery_fee_amount)}
                </span>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-stone-200 pt-2 text-base font-bold text-stone-900">
              <span>Grand Total</span>
              <span className="tabular-price">
                {formatINR(order.grand_total)}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Audit Timeline */}
      {order.order_status_history && order.order_status_history.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Order Activity Log</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-stone-600">
            {order.order_status_history.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-2 border-b border-stone-100 pb-2 last:border-0 last:pb-0"
              >
                <div>
                  <span className="font-semibold capitalize text-stone-900">
                    {entry.to_status}
                  </span>
                  {entry.note ? ` — ${entry.note}` : ""}
                </div>
                <span className="font-mono text-[11px] text-stone-400">
                  {new Date(entry.created_at).toLocaleTimeString("en-IN", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
