"use client";

import { useState } from "react";
import { RotateCcw, CheckCircle2, CreditCard, Banknote, Smartphone, ShieldCheck } from "lucide-react";
import { formatINRCompact } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export interface AdminPaymentRow {
  id: string;
  order_number: string;
  invoice_number: string | null;
  customer_name: string;
  provider: string;
  method: string;
  amount: number;
  status: string;
  provider_payment_id: string | null;
  paid_at: string | null;
  is_demo: boolean;
}

export interface PaymentSummaryTotals {
  totalCollected: number;
  upiTotal: number;
  cashTotal: number;
  cardTotal: number;
}

export function PaymentsManager({
  initialPayments,
  summary,
  providers,
  canRefund,
}: {
  initialPayments: AdminPaymentRow[];
  summary: PaymentSummaryTotals;
  providers: Array<{
    provider: string;
    label: string;
    mode: string;
    description: string;
  }>;
  canRefund: boolean;
}) {
  const [payments, setPayments] = useState(initialPayments);
  const [refundingId, setRefundingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function handleRefund(payment: AdminPaymentRow) {
    const reason = prompt(
      `Enter refund reason for ${payment.order_number} (${formatINRCompact(
        payment.amount
      )}):`
    );
    if (!reason || reason.trim().length < 3) return;

    setRefundingId(payment.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/payments/${payment.id}/refund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message ?? "Refund failed");
      }
      setPayments((prev) =>
        prev.map((p) => (p.id === payment.id ? { ...p, status: "refunded" } : p))
      );
      setFeedback({
        type: "ok",
        text: `Refunded ${formatINRCompact(payment.amount)} for ${payment.order_number}.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Could not process refund.",
      });
    } finally {
      setRefundingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-stone-900">
          Payment Management & Settlements
        </h1>
        <p className="text-sm text-stone-500">
          Track Cash, Manual UPI (UTR), Card POS settlements, refunds, and modular gateway readiness.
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

      {/* Settlement KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Captured</CardDescription>
            <CardTitle className="text-2xl font-bold tabular-price">
              {formatINRCompact(summary.totalCollected)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>UPI Settlements</span>
              <Smartphone className="h-4 w-4 text-[#C2410C]" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold tabular-price">
              {formatINRCompact(summary.upiTotal)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Cash Drawer</span>
              <Banknote className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold tabular-price">
              {formatINRCompact(summary.cashTotal)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Card POS</span>
              <CreditCard className="h-4 w-4 text-sky-600" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold tabular-price">
              {formatINRCompact(summary.cardTotal)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Modular Payment Providers */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {providers.map((prov) => (
          <Card key={prov.provider}>
            <CardContent className="p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-stone-900">
                  {prov.label}
                </span>
                <Badge
                  variant={
                    prov.mode === "active" || prov.mode === "configured"
                      ? "success"
                      : "info"
                  }
                >
                  <ShieldCheck className="h-3 w-3" />
                  {prov.mode === "ready_for_keys" ? "Plug-in Ready" : "Active"}
                </Badge>
              </div>
              <p className="text-[11px] text-stone-500">{prov.description}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Payments Ledger */}
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase text-stone-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Order / Invoice</th>
                <th className="px-4 py-3 font-semibold">Guest</th>
                <th className="px-4 py-3 font-semibold">Method & Ref</th>
                <th className="px-4 py-3 font-semibold">Amount</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                {canRefund ? (
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {payments.map((p) => (
                <tr key={p.id} className="hover:bg-stone-50/70">
                  <td className="px-4 py-3">
                    <p className="font-mono text-xs font-bold text-stone-900">
                      {p.order_number}
                    </p>
                    {p.invoice_number ? (
                      <p className="font-mono text-[11px] text-stone-400">
                        {p.invoice_number}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-stone-800">{p.customer_name}</td>
                  <td className="px-4 py-3">
                    <p className="text-xs font-semibold uppercase text-stone-800">
                      {p.method} ({p.provider.replace("_", " ")})
                    </p>
                    {p.provider_payment_id ? (
                      <p className="font-mono text-[11px] text-stone-500">
                        {p.provider_payment_id}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 tabular-price font-bold text-stone-900">
                    {formatINRCompact(p.amount)}
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      variant={
                        p.status === "captured"
                          ? "success"
                          : p.status === "refunded"
                          ? "danger"
                          : "warning"
                      }
                      className="capitalize"
                    >
                      {p.status}
                    </Badge>
                  </td>
                  {canRefund ? (
                    <td className="px-4 py-3 text-right">
                      {p.status === "captured" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          loading={refundingId === p.id}
                          onClick={() => void handleRefund(p)}
                          className="text-red-600 border-red-200 hover:bg-red-50"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Refund
                        </Button>
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
