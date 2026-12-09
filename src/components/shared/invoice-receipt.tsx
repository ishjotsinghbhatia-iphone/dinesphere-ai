"use client";

import { Download, Printer, FlaskConical } from "lucide-react";
import { formatINR } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { LoadedInvoiceRecord } from "@/lib/billing/invoice-loader";

export function InvoiceReceipt({
  invoice,
  showActions = true,
}: {
  invoice: LoadedInvoiceRecord;
  showActions?: boolean;
}) {
  return (
    <div className="space-y-4">
      {showActions ? (
        <div className="flex flex-wrap items-center justify-end gap-2 print:hidden">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
          >
            <Printer className="h-4 w-4" />
            Print Receipt
          </Button>
          <a
            href={`/api/v1/invoices/${invoice.id}/pdf`}
            download={`${invoice.invoice_number}.pdf`}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[#C2410C] px-3 text-xs font-semibold text-white hover:bg-[#9A3412]"
          >
            <Download className="h-3.5 w-3.5" />
            Download PDF
          </a>
        </div>
      ) : null}

      <div className="rounded-2xl border border-stone-200 bg-white p-6 sm:p-8 shadow-xs space-y-6 print:border-0 print:shadow-none print:p-0">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-5">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-extrabold text-[#C2410C]">
              {invoice.restaurant_snapshot.name ?? "Urban Zaika Café"}
            </h2>
            {invoice.restaurant_snapshot.address ? (
              <p className="text-xs text-stone-600 max-w-sm">
                {invoice.restaurant_snapshot.address}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-3 pt-1 text-[11px] text-stone-500 font-mono">
              {invoice.restaurant_snapshot.gstin ? (
                <span>GSTIN: {invoice.restaurant_snapshot.gstin}</span>
              ) : null}
              {invoice.restaurant_snapshot.fssai ? (
                <span>FSSAI: {invoice.restaurant_snapshot.fssai}</span>
              ) : null}
            </div>
          </div>

          <div className="text-left sm:text-right space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Tax Invoice
            </p>
            <p className="font-mono text-sm font-extrabold text-stone-900">
              {invoice.invoice_number}
            </p>
            <p className="text-xs text-stone-500">
              {new Date(invoice.issued_at).toLocaleString("en-IN", {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </p>
            <div>
              <Badge
                variant={
                  invoice.payment_status === "paid"
                    ? "success"
                    : invoice.payment_status === "partial"
                    ? "warning"
                    : invoice.payment_status === "refunded"
                    ? "danger"
                    : "outline"
                }
                className="uppercase"
              >
                {invoice.payment_status}
              </Badge>
            </div>
          </div>
        </div>

        {/* Customer & Order Meta */}
        <div className="grid gap-3 sm:grid-cols-2 rounded-xl bg-stone-50 p-4 text-xs">
          <div className="space-y-0.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Billed To
            </p>
            <p className="font-bold text-stone-900">
              {invoice.customer_snapshot.name ?? "Walk-in Guest"}
            </p>
            {invoice.customer_snapshot.phone ? (
              <p className="text-stone-600">{invoice.customer_snapshot.phone}</p>
            ) : null}
          </div>
          <div className="space-y-0.5 sm:text-right">
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Order Reference
            </p>
            <p className="font-semibold text-stone-900 capitalize">
              {(invoice.customer_snapshot.order_type ?? "dine_in").replace("_", " ")}
              {invoice.customer_snapshot.table_number
                ? ` • Table ${invoice.customer_snapshot.table_number}`
                : ""}
            </p>
            {invoice.order_number ? (
              <p className="font-mono text-stone-600">{invoice.order_number}</p>
            ) : null}
          </div>
        </div>

        {/* Line Items Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-stone-200 text-[11px] uppercase text-stone-500">
              <tr>
                <th className="py-2 pr-3 font-semibold">Item</th>
                <th className="py-2 px-2 text-center font-semibold">Qty</th>
                <th className="py-2 px-2 text-right font-semibold">Rate</th>
                <th className="py-2 pl-2 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {invoice.line_items_snapshot.map((line, idx) => (
                <tr key={idx}>
                  <td className="py-2.5 pr-3 font-medium text-stone-900">
                    {line.item_name}
                    {line.variant_name ? (
                      <span className="text-xs text-stone-500">
                        {" "}
                        ({line.variant_name})
                      </span>
                    ) : null}
                  </td>
                  <td className="py-2.5 px-2 text-center tabular-price text-stone-700">
                    {line.quantity}
                  </td>
                  <td className="py-2.5 px-2 text-right tabular-price text-stone-600">
                    {formatINR(line.unit_price)}
                  </td>
                  <td className="py-2.5 pl-2 text-right tabular-price font-semibold text-stone-900">
                    {formatINR(line.line_total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Tax & Financial Breakdown */}
        <div className="flex justify-end border-t border-stone-200 pt-4">
          <div className="w-full sm:w-72 space-y-1.5 text-xs text-stone-600">
            <div className="flex justify-between">
              <span>Item Subtotal</span>
              <span className="tabular-price">{formatINR(invoice.subtotal)}</span>
            </div>
            {invoice.discount_amount > 0 ? (
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>Coupon Discount</span>
                <span className="tabular-price">
                  -{formatINR(invoice.discount_amount)}
                </span>
              </div>
            ) : null}
            {invoice.loyalty_discount_amount > 0 ? (
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>Loyalty Discount</span>
                <span className="tabular-price">
                  -{formatINR(invoice.loyalty_discount_amount)}
                </span>
              </div>
            ) : null}
            <div className="flex justify-between">
              <span>Taxable Value</span>
              <span className="tabular-price">
                {formatINR(invoice.taxable_amount)}
              </span>
            </div>
            {invoice.cgst_amount > 0 ? (
              <div className="flex justify-between">
                <span>CGST ({invoice.cgst_percent}%)</span>
                <span className="tabular-price">
                  {formatINR(invoice.cgst_amount)}
                </span>
              </div>
            ) : null}
            {invoice.sgst_amount > 0 ? (
              <div className="flex justify-between">
                <span>SGST ({invoice.sgst_percent}%)</span>
                <span className="tabular-price">
                  {formatINR(invoice.sgst_amount)}
                </span>
              </div>
            ) : null}
            {invoice.service_charge_amount > 0 ? (
              <div className="flex justify-between">
                <span>Service Charge</span>
                <span className="tabular-price">
                  {formatINR(invoice.service_charge_amount)}
                </span>
              </div>
            ) : null}
            {invoice.delivery_fee_amount > 0 ? (
              <div className="flex justify-between">
                <span>Delivery Fee</span>
                <span className="tabular-price">
                  {formatINR(invoice.delivery_fee_amount)}
                </span>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-stone-300 pt-2 text-base font-extrabold text-stone-900">
              <span>Grand Total</span>
              <span className="tabular-price text-[#C2410C]">
                {formatINR(invoice.grand_total)}
              </span>
            </div>
          </div>
        </div>

        {/* Payment Summary */}
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            Payment Method:{" "}
            <strong className="text-stone-900">
              {invoice.payment_method_summary}
            </strong>
          </span>
          {invoice.is_demo ? (
            <span className="inline-flex items-center gap-1 font-medium text-amber-800">
              <FlaskConical className="h-3.5 w-3.5" />
              Synthetic Demo Invoice
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
