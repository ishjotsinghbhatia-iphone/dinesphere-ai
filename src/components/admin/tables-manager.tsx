"use client";

import { useMemo, useState } from "react";
import {
  Plus,
  QrCode,
  Download,
  RefreshCw,
  CheckCircle2,
  Users,
  X,
  Eraser,
  Printer,
  Receipt,
} from "lucide-react";
import type { TableStatus } from "@/types/domain";
import { formatINRCompact } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";

export interface AdminTableRow {
  id: string;
  table_number: string;
  label: string | null;
  zone: string;
  capacity: number;
  qr_token: string;
  qr_url: string;
  status: TableStatus;
  active_order_count: number;
  active_order_total: number;
}

interface QrPreviewData {
  table_id: string;
  table_number: string;
  label: string | null;
  zone: string;
  restaurant_name: string;
  qr_url: string;
  png_data_url: string;
}

const STATUS_BADGE: Record<TableStatus, BadgeVariant> = {
  available: "success",
  occupied: "warning",
  billing: "brand",
  reserved: "info",
  inactive: "outline",
};

export function TablesManager({
  initialTables,
  canManage,
  canBillAndClear,
}: {
  initialTables: AdminTableRow[];
  canManage: boolean;
  canBillAndClear: boolean;
}) {
  const [tables, setTables] = useState(initialTables);
  const [zoneFilter, setZoneFilter] = useState("All");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Add Table modal
  const [createOpen, setCreateOpen] = useState(false);
  const [tableNumber, setTableNumber] = useState("");
  const [label, setLabel] = useState("");
  const [zone, setZone] = useState("Indoor");
  const [capacity, setCapacity] = useState(4);
  const [saving, setSaving] = useState(false);

  // QR Modal
  const [qrData, setQrData] = useState<QrPreviewData | null>(null);
  const [loadingQrId, setLoadingQrId] = useState<string | null>(null);
  const [clearingId, setClearingId] = useState<string | null>(null);
  const [billingId, setBillingId] = useState<string | null>(null);
  const [tableBill, setTableBill] = useState<{
    table: { table_number: string; zone: string };
    orders: Array<{ id: string; order_number: string; grand_total: number; payment_status: string }>;
    totals: {
      subtotal: number;
      discount_amount: number;
      cgst_amount: number;
      sgst_amount: number;
      service_charge_amount: number;
      grand_total: number;
      balance_due: number;
    };
  } | null>(null);

  const zones = useMemo(() => {
    const unique = Array.from(new Set(tables.map((t) => t.zone)));
    return ["All", ...unique];
  }, [tables]);

  const filteredTables = useMemo(() => {
    return zoneFilter === "All"
      ? tables
      : tables.filter((t) => t.zone === zoneFilter);
  }, [tables, zoneFilter]);

  async function refresh() {
    const res = await fetch("/api/v1/admin/tables");
    const json = await res.json();
    if (res.ok && Array.isArray(json.data)) {
      setTables(json.data);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/admin/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          table_number: tableNumber,
          label: label || null,
          zone,
          capacity: Number(capacity),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message ?? "Failed to create table");
      }
      await refresh();
      setCreateOpen(false);
      setTableNumber("");
      setLabel("");
      setFeedback({ type: "ok", text: `Table ${tableNumber} created with unique QR code.` });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Could not create table.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function openQrModal(table: AdminTableRow) {
    setLoadingQrId(table.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/tables/${table.id}/qr`);
      const json = await res.json();
      if (!res.ok || !json.data) {
        throw new Error(json?.error?.message ?? "Failed to generate QR code");
      }
      setQrData(json.data);
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "QR generation failed.",
      });
    } finally {
      setLoadingQrId(null);
    }
  }

  async function handleRegenerateQr(tableId: string) {
    if (
      !confirm(
        "Regenerate this table's QR token? Previously printed QR cards for this table will stop working."
      )
    ) {
      return;
    }

    const res = await fetch(`/api/v1/admin/tables/${tableId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ regenerate_qr: true }),
    });
    if (res.ok) {
      await refresh();
      const updated = tables.find((t) => t.id === tableId);
      if (updated) await openQrModal(updated);
      setFeedback({ type: "ok", text: "QR token rotated securely." });
    }
  }

  async function handleGenerateTableBill(table: AdminTableRow) {
    setBillingId(table.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/tables/${table.id}/bill`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.data) {
        throw new Error(json?.error?.message ?? "Failed to generate table bill");
      }
      setTableBill(json.data);
      await refresh();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Table billing failed.",
      });
    } finally {
      setBillingId(null);
    }
  }

  async function handleClearTable(table: AdminTableRow) {
    if (!confirm(`Close active sessions and mark ${table.table_number} as Available?`)) {
      return;
    }
    setClearingId(table.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/tables/${table.id}/clear`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message ?? "Failed to clear table");
      }
      await refresh();
      setFeedback({
        type: "ok",
        text: `Table ${table.table_number} cleared and marked Available.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Clear failed.",
      });
    } finally {
      setClearingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-stone-900">
            Tables & QR Code Management ({tables.length})
          </h1>
          <p className="text-sm text-stone-500">
            Track live occupancy, generate tamper-proof table QRs, and clear settled tables.
          </p>
        </div>
        {canManage ? (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Table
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

      {/* Zone Tabs */}
      <div className="flex flex-wrap gap-2">
        {zones.map((z) => (
          <button
            key={z}
            type="button"
            onClick={() => setZoneFilter(z)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              zoneFilter === z
                ? "bg-[#1C1917] text-white"
                : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
            }`}
          >
            {z}
          </button>
        ))}
      </div>

      {/* Floor Plan Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {filteredTables.map((table) => (
          <Card key={table.id} className="flex flex-col justify-between">
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardTitle className="font-display text-lg">
                    {table.table_number}
                  </CardTitle>
                  <p className="text-xs text-stone-500">
                    {table.label ?? table.zone} • {table.zone}
                  </p>
                </div>
                <Badge variant={STATUS_BADGE[table.status]} className="capitalize">
                  {table.status}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between text-stone-600">
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" />
                  Seats {table.capacity}
                </span>
                {table.active_order_count > 0 ? (
                  <span className="font-semibold text-[#C2410C] tabular-price">
                    {table.active_order_count} order(s) •{" "}
                    {formatINRCompact(table.active_order_total)}
                  </span>
                ) : (
                  <span className="text-stone-400">No active orders</span>
                )}
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-stone-100">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  loading={loadingQrId === table.id}
                  onClick={() => openQrModal(table)}
                >
                  <QrCode className="h-3.5 w-3.5" />
                  QR
                </Button>

                {canBillAndClear && table.active_order_count > 0 ? (
                  <Button
                    size="sm"
                    variant="primary"
                    loading={billingId === table.id}
                    onClick={() => void handleGenerateTableBill(table)}
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    Bill
                  </Button>
                ) : null}

                {canBillAndClear && table.status !== "available" ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={clearingId === table.id}
                    onClick={() => handleClearTable(table)}
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    Clear
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Add Table Modal */}
      {createOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-stone-900">
                Add Dining Table
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="tbl-num">Table Number</Label>
                  <Input
                    id="tbl-num"
                    required
                    placeholder="T-21"
                    value={tableNumber}
                    onChange={(e) => setTableNumber(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tbl-cap">Seats</Label>
                  <Input
                    id="tbl-cap"
                    type="number"
                    min={1}
                    max={30}
                    required
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tbl-zone">Zone</Label>
                <select
                  id="tbl-zone"
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                >
                  <option value="Indoor">Indoor</option>
                  <option value="Window">Window</option>
                  <option value="Lounge">Lounge</option>
                  <option value="Patio">Patio</option>
                  <option value="Counter">Counter</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tbl-label">Friendly Label (optional)</Label>
                <Input
                  id="tbl-label"
                  placeholder="Corner Booth 21"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCreateOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={saving}>
                  Create Table & QR
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* QR Code Preview, Download & Print Modal */}
      {qrData ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
          onClick={() => setQrData(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#C2410C]">
                Table QR Card
              </span>
              <button
                type="button"
                onClick={() => setQrData(null)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-2xl border-2 border-dashed border-stone-200 p-5 space-y-3 bg-[#FAF7F2]">
              <div>
                <h3 className="font-display text-lg font-extrabold text-stone-900">
                  {qrData.restaurant_name}
                </h3>
                <p className="text-xs font-semibold text-[#C2410C]">
                  Table {qrData.table_number} • {qrData.zone}
                </p>
              </div>

              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrData.png_data_url}
                alt={`QR Code for Table ${qrData.table_number}`}
                className="mx-auto h-52 w-52 rounded-xl border border-stone-200 bg-white p-2"
              />

              <p className="text-[11px] text-stone-600">
                Scan to browse menu, customise & order from your table
              </p>
            </div>

            <p className="truncate rounded-lg bg-stone-100 px-3 py-1.5 font-mono text-[11px] text-stone-600">
              {qrData.qr_url}
            </p>

            <div className="grid grid-cols-2 gap-2">
              <a
                href={qrData.png_data_url}
                download={`urban-zaika-${qrData.table_number}-qr.png`}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#C2410C] px-3 text-xs font-semibold text-white hover:bg-[#9A3412]"
              >
                <Download className="h-3.5 w-3.5" />
                Download PNG
              </a>
              <a
                href={`/api/v1/admin/tables/${qrData.table_id}/qr?format=svg`}
                download={`urban-zaika-${qrData.table_number}-qr.svg`}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-800 hover:bg-stone-50"
              >
                <Download className="h-3.5 w-3.5" />
                Download SVG
              </a>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-stone-100 text-xs">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 font-medium text-stone-700 hover:text-stone-900 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Card
              </button>

              {canManage ? (
                <button
                  type="button"
                  onClick={() => handleRegenerateQr(qrData.table_id)}
                  className="inline-flex items-center gap-1 font-medium text-amber-700 hover:text-amber-900 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Rotate QR Token
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Consolidated Table-Wise Bill Modal */}
      {tableBill ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
          onClick={() => setTableBill(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div>
                <h2 className="font-display text-lg font-bold text-stone-900">
                  Table {tableBill.table.table_number} Consolidated Bill
                </h2>
                <p className="text-xs text-stone-500">
                  {tableBill.orders.length} active order(s) • {tableBill.table.zone} Zone
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTableBill(null)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              {tableBill.orders.map((ord) => (
                <div
                  key={ord.id}
                  className="flex items-center justify-between rounded-lg bg-stone-50 px-3 py-2"
                >
                  <span className="font-mono font-semibold text-stone-900">
                    {ord.order_number}
                  </span>
                  <span className="tabular-price font-semibold">
                    {formatINRCompact(ord.grand_total)} ({ord.payment_status})
                  </span>
                </div>
              ))}
            </div>

            <div className="border-t border-stone-200 pt-3 space-y-1 text-xs text-stone-600">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="tabular-price">
                  {formatINRCompact(tableBill.totals.subtotal)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>GST (CGST + SGST)</span>
                <span className="tabular-price">
                  {formatINRCompact(
                    tableBill.totals.cgst_amount + tableBill.totals.sgst_amount
                  )}
                </span>
              </div>
              <div className="flex justify-between pt-1.5 text-sm font-bold text-stone-900">
                <span>Consolidated Total</span>
                <span className="tabular-price">
                  {formatINRCompact(tableBill.totals.grand_total)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-[#C2410C]">
                <span>Balance Due</span>
                <span className="tabular-price">
                  {formatINRCompact(tableBill.totals.balance_due)}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                Print
              </Button>
              <Button onClick={() => setTableBill(null)}>Done</Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
