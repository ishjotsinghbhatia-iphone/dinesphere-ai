"use client";

import { useMemo, useState } from "react";
import {
  Search,
  Eye,
  Download,
  IndianRupee,
  X,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { formatINR } from "@/lib/utils";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { InvoiceReceipt } from "@/components/shared/invoice-receipt";
import type { LoadedInvoiceRecord } from "@/lib/billing/invoice-loader";
import type { PaymentMethod } from "@/types/domain";

export interface AdminInvoiceRow {
  id: string;
  order_id: string;
  invoice_number: string;
  issued_at: string;
  customer_name: string;
  order_number: string;
  order_type: string;
  subtotal: number;
  tax_total: number;
  grand_total: number;
  payment_method_summary: string;
  payment_status: string;
  is_demo: boolean;
}

const PAY_BADGE: Record<string, BadgeVariant> = {
  paid: "success",
  partial: "warning",
  unpaid: "danger",
  refunded: "outline",
};

export function BillingManager({
  initialInvoices,
  canRecordPayment,
}: {
  initialInvoices: AdminInvoiceRow[];
  canRecordPayment: boolean;
}) {
  const [invoices, setInvoices] = useState(initialInvoices);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [demoFilter, setDemoFilter] = useState<"all" | "live" | "demo">("all");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Preview Modal
  const [previewInvoice, setPreviewInvoice] = useState<LoadedInvoiceRecord | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);

  // Record Payment Modal
  const [payTarget, setPayTarget] = useState<AdminInvoiceRow | null>(null);
  const [payMethod, setPayMethod] = useState<PaymentMethod>("upi");
  const [payAmount, setPayAmount] = useState("");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [recording, setRecording] = useState(false);

  const filtered = useMemo(() => {
    return invoices.filter((inv) => {
      if (statusFilter !== "all" && inv.payment_status !== statusFilter) return false;
      if (demoFilter === "live" && inv.is_demo) return false;
      if (demoFilter === "demo" && !inv.is_demo) return false;
      if (q.trim()) {
        const needle = q.toLowerCase();
        return (
          inv.invoice_number.toLowerCase().includes(needle) ||
          inv.order_number.toLowerCase().includes(needle) ||
          inv.customer_name.toLowerCase().includes(needle)
        );
      }
      return true;
    });
  }, [invoices, q, statusFilter, demoFilter]);

  async function refresh() {
    const res = await fetch("/api/v1/admin/invoices");
    const json = await res.json();
    if (res.ok && Array.isArray(json.data)) {
      setInvoices(
        json.data.map((row: Record<string, unknown>) => {
          const cust = row.customer_snapshot as { name?: string } | null;
          const ord = Array.isArray(row.orders) ? row.orders[0] : row.orders;
          return {
            id: String(row.id),
            order_id: String(row.order_id),
            invoice_number: String(row.invoice_number),
            issued_at: String(row.issued_at),
            customer_name: String(cust?.name ?? "Guest"),
            order_number: String((ord as Record<string, unknown>)?.order_number ?? ""),
            order_type: String((ord as Record<string, unknown>)?.order_type ?? "dine_in"),
            subtotal: Number(row.subtotal ?? 0),
            tax_total:
              Number(row.cgst_amount ?? 0) + Number(row.sgst_amount ?? 0),
            grand_total: Number(row.grand_total ?? 0),
            payment_method_summary: String(row.payment_method_summary ?? "Unpaid"),
            payment_status: String(row.payment_status ?? "unpaid"),
            is_demo: Boolean(row.is_demo),
          };
        })
      );
    }
  }

  async function openPreview(invoiceId: string) {
    setLoadingPreviewId(invoiceId);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/invoices/${invoiceId}`);
      const json = await res.json();
      if (!res.ok || !json.data) {
        throw new Error(json?.error?.message ?? "Failed to load invoice preview");
      }
      setPreviewInvoice(json.data);
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Preview error.",
      });
    } finally {
      setLoadingPreviewId(null);
    }
  }

  function openPaymentModal(inv: AdminInvoiceRow) {
    setPayTarget(inv);
    setPayMethod("upi");
    setPayAmount(inv.grand_total.toFixed(2));
    setPayRef("");
    setPayNotes("");
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payTarget) return;
    setRecording(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/v1/admin/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: payTarget.order_id,
          method: payMethod,
          amount: Number(payAmount),
          provider_payment_id: payRef.trim() || null,
          notes: payNotes.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message ?? "Payment recording failed");
      }

      await refresh();
      setPayTarget(null);
      setFeedback({
        type: "ok",
        text: `Recorded ${payMethod.toUpperCase()} payment of ${formatINR(
          Number(payAmount)
        )} for ${payTarget.invoice_number}.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Could not record payment.",
      });
    } finally {
      setRecording(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-stone-900">
          Billing & Tax Invoices ({filtered.length})
        </h1>
        <p className="text-sm text-stone-500">
          Preview GST invoices, download server-generated PDFs, and record Cash / UPI settlements.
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
            placeholder="Search invoice #, order #, or guest name..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="pl-10"
          />
        </div>

        <select
          aria-label="Filter payment status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-xl border border-stone-300 bg-white px-3 text-sm"
        >
          <option value="all">All Payment Statuses</option>
          <option value="unpaid">Unpaid</option>
          <option value="partial">Partial</option>
          <option value="paid">Paid</option>
          <option value="refunded">Refunded</option>
        </select>

        <select
          aria-label="Filter source"
          value={demoFilter}
          onChange={(e) =>
            setDemoFilter(e.target.value as "all" | "live" | "demo")
          }
          className="h-10 rounded-xl border border-stone-300 bg-white px-3 text-sm"
        >
          <option value="all">All Invoices</option>
          <option value="live">Genuine Live Only</option>
          <option value="demo">Synthetic Demo Only</option>
        </select>
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase text-stone-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Invoice #</th>
                <th className="px-4 py-3 font-semibold">Guest & Order</th>
                <th className="px-4 py-3 font-semibold">GST</th>
                <th className="px-4 py-3 font-semibold">Total</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.map((inv) => (
                <tr key={inv.id} className="hover:bg-stone-50/70">
                  <td className="px-4 py-3">
                    <p className="font-mono text-xs font-bold text-stone-900">
                      {inv.invoice_number}
                    </p>
                    <p className="text-[11px] text-stone-400">
                      {new Date(inv.issued_at).toLocaleDateString("en-IN")}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-stone-900">
                      {inv.customer_name}
                    </p>
                    <p className="text-[11px] text-stone-500 font-mono">
                      {inv.order_number} •{" "}
                      <span className="capitalize">
                        {inv.order_type.replace("_", " ")}
                      </span>
                    </p>
                  </td>
                  <td className="px-4 py-3 tabular-price text-xs text-stone-600">
                    {formatINR(inv.tax_total)}
                  </td>
                  <td className="px-4 py-3 tabular-price font-bold text-stone-900">
                    {formatINR(inv.grand_total)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <Badge
                        variant={PAY_BADGE[inv.payment_status] ?? "outline"}
                        className="capitalize"
                      >
                        {inv.payment_status}
                      </Badge>
                      <span className="text-[11px] text-stone-500">
                        {inv.payment_method_summary}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void openPreview(inv.id)}
                        disabled={loadingPreviewId === inv.id}
                        title="Preview Receipt"
                      >
                        {loadingPreviewId === inv.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </Button>

                      <a
                        href={`/api/v1/invoices/${inv.id}/pdf`}
                        download={`${inv.invoice_number}.pdf`}
                        title="Download PDF"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-stone-700 hover:bg-stone-100"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>

                      {canRecordPayment &&
                      (inv.payment_status === "unpaid" ||
                        inv.payment_status === "partial") ? (
                        <Button
                          size="sm"
                          onClick={() => openPaymentModal(inv)}
                        >
                          <IndianRupee className="h-3 w-3" />
                          Pay
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Receipt Preview Modal */}
      {previewInvoice ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 overflow-y-auto"
          onClick={() => setPreviewInvoice(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl bg-[#FAF7F2] p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between print:hidden">
              <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                Invoice Preview
              </span>
              <button
                type="button"
                onClick={() => setPreviewInvoice(null)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-200 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <InvoiceReceipt invoice={previewInvoice} />
          </div>
        </div>
      ) : null}

      {/* Record Payment Modal */}
      {payTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
          onClick={() => setPayTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-stone-900">
                  Record Payment
                </h2>
                <p className="text-xs text-stone-500 font-mono">
                  {payTarget.invoice_number} • Total {formatINR(payTarget.grand_total)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="pay-method">Payment Method</Label>
                <select
                  id="pay-method"
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                >
                  <option value="upi">Manual UPI / QR Transfer</option>
                  <option value="cash">Cash Counter</option>
                  <option value="card">Card POS Terminal</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pay-amount">Amount Received (INR ₹)</Label>
                <Input
                  id="pay-amount"
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pay-ref">
                  {payMethod === "upi"
                    ? "UPI UTR / Reference Number"
                    : "Receipt / Terminal Ref (optional)"}
                </Label>
                <Input
                  id="pay-ref"
                  placeholder={payMethod === "upi" ? "e.g. UTR432198765432" : "Optional"}
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pay-notes">Notes (optional)</Label>
                <Input
                  id="pay-notes"
                  placeholder="Paid at counter..."
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPayTarget(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={recording}>
                  Confirm Payment
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
