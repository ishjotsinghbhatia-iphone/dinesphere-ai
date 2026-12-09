"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ReceiptText, ArrowRight, Loader2 } from "lucide-react";
import { formatINRCompact } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface CustomerOrderRow {
  id: string;
  order_number: string;
  order_type: string;
  status: string;
  grand_total: number;
  payment_status: string;
  placed_at: string;
  order_items: { id: string; item_name: string; quantity: number }[];
}

export default function CustomerOrdersPage() {
  const [orders, setOrders] = useState<CustomerOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/v1/orders")
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          setError(json?.error?.message ?? "Unable to load orders.");
        } else {
          setOrders(json.data ?? []);
        }
      })
      .catch(() => setError("Network error while loading orders."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-stone-900">
          Your Orders
        </h1>
        <p className="text-sm text-stone-600">
          Track active orders or review past receipts from this session or account.
        </p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-14 text-stone-500 gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading your orders...
        </div>
      ) : error ? (
        <Card className="border-amber-200 bg-amber-50/70">
          <CardContent className="p-5 text-sm text-amber-900">{error}</CardContent>
        </Card>
      ) : orders.length === 0 ? (
        <Card>
          <CardContent className="py-14 text-center space-y-3">
            <ReceiptText className="h-10 w-10 text-stone-300 mx-auto" />
            <p className="font-display text-base font-bold text-stone-900">
              No orders found yet
            </p>
            <p className="text-xs text-stone-500">
              Orders you place as a guest, at a QR table, or while signed in
              will appear here.
            </p>
            <Link href="/menu">
              <Button size="sm">Order Now</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => (
            <Link key={order.id} href={`/orders/${order.id}`} className="block">
              <Card className="transition-shadow hover:shadow-md">
                <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-stone-900">
                        {order.order_number}
                      </span>
                      <Badge
                        variant={
                          order.status === "completed"
                            ? "success"
                            : order.status === "cancelled"
                            ? "danger"
                            : "brand"
                        }
                        className="capitalize"
                      >
                        {order.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-stone-600">
                      {order.order_items
                        .map((i) => `${i.quantity}× ${i.item_name}`)
                        .join(", ")}
                    </p>
                    <p className="text-[11px] text-stone-400 capitalize">
                      {order.order_type.replace("_", " ")} •{" "}
                      {new Date(order.placed_at).toLocaleString("en-IN")}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="tabular-price font-bold text-stone-900">
                      {formatINRCompact(order.grand_total)}
                    </span>
                    <ArrowRight className="h-4 w-4 text-stone-400" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
