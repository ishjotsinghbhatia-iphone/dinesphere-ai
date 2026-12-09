"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChefHat,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  RefreshCw,
  Radio,
  Clock,
  BellRing,
  Check,
  Flame,
  AlertTriangle,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import { canRoleTransitionOrder, hasPermission } from "@/lib/auth/rbac";
import { getTicketUrgency, playKitchenAlertChime } from "@/lib/kds/helpers";
import type { KdsItemStatus, OrderStatus, StaffRole } from "@/types/domain";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export interface KdsAddonSnapshot {
  id: string;
  name: string;
  price: number;
}

export interface KdsItemRecord {
  id: string;
  item_name: string;
  variant_name: string | null;
  addons_snapshot: KdsAddonSnapshot[] | null;
  customisation_notes: string | null;
  quantity: number;
  kds_status: KdsItemStatus;
}

export interface KdsTicketRecord {
  id: string;
  order_number: string;
  order_type: string;
  status: OrderStatus;
  customer_name: string;
  special_instructions: string | null;
  estimated_prep_minutes: number;
  placed_at: string;
  is_demo: boolean;
  dining_tables:
    | { table_number: string; label: string | null; zone: string }
    | { table_number: string; label: string | null; zone: string }[]
    | null;
  order_items: KdsItemRecord[];
}

const NEXT_ITEM_STATUS: Record<KdsItemStatus, KdsItemStatus> = {
  queued: "preparing",
  preparing: "ready",
  ready: "ready",
  served: "served",
};

export function KdsBoard({
  initialTickets,
  restaurantId,
  staffRole,
}: {
  initialTickets: KdsTicketRecord[];
  restaurantId: string;
  staffRole: StaffRole;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tickets, setTickets] = useState<KdsTicketRecord[]>(initialTickets);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [realtimeLive, setRealtimeLive] = useState(false);
  const [flashAlert, setFlashAlert] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const canUpdateKds = hasPermission(staffRole, "kds:update");

  // Live 1-second timer for accurate kitchen pass elapsed clocks
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchTickets = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/v1/admin/kds");
      const json = await res.json();
      if (res.ok && Array.isArray(json.data)) {
        setTickets(json.data);
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Subscribe to Supabase Realtime on both `orders` and `order_items`
  useEffect(() => {
    if (!isSupabaseConfigured()) return;

    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel(`kds-live-${restaurantId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "orders",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        (payload: { new?: Record<string, unknown> }) => {
          const ordNum = String(payload.new?.order_number ?? "New Order");
          setFlashAlert(`Incoming Kitchen Ticket: ${ordNum}`);
          if (soundEnabled) {
            playKitchenAlertChime();
          }
          setTimeout(() => setFlashAlert(null), 6000);
          void fetchTickets();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "orders",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        () => {
          void fetchTickets();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "order_items",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        () => {
          void fetchTickets();
        }
      )
      .subscribe((status) => {
        setRealtimeLive(status === "SUBSCRIBED");
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [restaurantId, soundEnabled, fetchTickets]);

  async function toggleFullscreen() {
    if (!document.fullscreenElement && containerRef.current) {
      await containerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  }

  async function handleOrderBump(orderId: string, nextStatus: OrderStatus) {
    setBusyId(orderId);
    try {
      const res = await fetch(`/api/v1/admin/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        await fetchTickets();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleItemTap(item: KdsItemRecord) {
    if (!canUpdateKds || item.kds_status === "ready" || item.kds_status === "served") {
      return;
    }
    const next = NEXT_ITEM_STATUS[item.kds_status];
    setBusyId(item.id);
    try {
      const res = await fetch(`/api/v1/admin/kds/items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kds_status: next }),
      });
      if (res.ok) {
        await fetchTickets();
      }
    } finally {
      setBusyId(null);
    }
  }

  const columns = useMemo(
    () => ({
      incoming: tickets.filter(
        (t) => t.status === "pending" || t.status === "accepted"
      ),
      preparing: tickets.filter((t) => t.status === "preparing"),
      ready: tickets.filter((t) => t.status === "ready"),
    }),
    [tickets]
  );

  function renderTicketCard(ticket: KdsTicketRecord) {
    const table = Array.isArray(ticket.dining_tables)
      ? ticket.dining_tables[0]
      : ticket.dining_tables;
    const { elapsedLabel, urgency } = getTicketUrgency(
      ticket.placed_at,
      ticket.estimated_prep_minutes,
      nowMs
    );

    const borderColor =
      urgency === "overdue"
        ? "border-red-500 ring-1 ring-red-500/40"
        : urgency === "warning"
        ? "border-amber-400"
        : "border-stone-700";

    const canAccept = canRoleTransitionOrder(staffRole, ticket.status, "accepted");
    const canStartPrep = canRoleTransitionOrder(
      staffRole,
      ticket.status,
      "preparing"
    );
    const canMarkReady = canRoleTransitionOrder(staffRole, ticket.status, "ready");
    const canServe = canRoleTransitionOrder(staffRole, ticket.status, "served");

    return (
      <div
        key={ticket.id}
        className={`rounded-2xl border bg-stone-900 text-stone-100 shadow-md overflow-hidden flex flex-col ${borderColor}`}
      >
        {/* Ticket Header */}
        <div
          className={`flex items-center justify-between px-4 py-3 border-b border-stone-800 ${
            urgency === "overdue"
              ? "bg-red-950/70"
              : urgency === "warning"
              ? "bg-amber-950/50"
              : "bg-stone-800/70"
          }`}
        >
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-extrabold text-white">
                {ticket.order_number}
              </span>
              {table ? (
                <span className="rounded-md bg-orange-500 px-2 py-0.5 text-[11px] font-bold text-white">
                  {table.table_number}
                </span>
              ) : (
                <span className="rounded-md bg-sky-500/20 border border-sky-400/40 px-2 py-0.5 text-[10px] font-bold uppercase text-sky-200">
                  {ticket.order_type.replace("_", " ")}
                </span>
              )}
            </div>
            <p className="text-[11px] text-stone-400 mt-0.5">
              {ticket.customer_name} • SLA {ticket.estimated_prep_minutes}m
            </p>
          </div>

          <div
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-xs font-bold ${
              urgency === "overdue"
                ? "bg-red-600 text-white animate-pulse"
                : urgency === "warning"
                ? "bg-amber-500 text-stone-950"
                : "bg-stone-800 text-stone-200"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            {elapsedLabel}
          </div>
        </div>

        {/* Itemized Dishes & Customisations */}
        <div className="p-3.5 space-y-2 flex-1">
          {ticket.order_items.map((item) => {
            const addons = Array.isArray(item.addons_snapshot)
              ? item.addons_snapshot
              : [];
            const isItemReady =
              item.kds_status === "ready" || item.kds_status === "served";
            const isItemCooking = item.kds_status === "preparing";

            return (
              <button
                key={item.id}
                type="button"
                disabled={!canUpdateKds || busyId === item.id || isItemReady}
                onClick={() => void handleItemTap(item)}
                className={`w-full text-left rounded-xl border p-2.5 transition-colors ${
                  isItemReady
                    ? "border-emerald-700/60 bg-emerald-950/40 text-emerald-200"
                    : isItemCooking
                    ? "border-orange-500/60 bg-orange-950/40 text-orange-100 cursor-pointer hover:bg-orange-950/60"
                    : "border-stone-800 bg-stone-950/70 text-stone-100 cursor-pointer hover:border-stone-600"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-stone-800 font-mono text-xs font-extrabold text-orange-400">
                      {item.quantity}×
                    </span>
                    <div>
                      <p
                        className={`text-sm font-bold leading-snug ${
                          isItemReady ? "line-through opacity-80" : ""
                        }`}
                      >
                        {item.item_name}
                      </p>
                      {item.variant_name ? (
                        <p className="text-[11px] text-stone-400">
                          Size: {item.variant_name}
                        </p>
                      ) : null}
                      {addons.length > 0 ? (
                        <p className="text-[11px] text-sky-300">
                          + {addons.map((a) => a.name).join(", ")}
                        </p>
                      ) : null}
                      {item.customisation_notes ? (
                        <p className="mt-1 inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-amber-300">
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          {item.customisation_notes}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <span className="shrink-0">
                    {isItemReady ? (
                      <Check className="h-4 w-4 text-emerald-400" />
                    ) : isItemCooking ? (
                      <Flame className="h-4 w-4 text-orange-400" />
                    ) : (
                      <span className="text-[10px] uppercase font-semibold text-stone-500">
                        Tap
                      </span>
                    )}
                  </span>
                </div>
              </button>
            );
          })}

          {ticket.special_instructions ? (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
              <strong className="uppercase text-[10px] tracking-wider block text-amber-400">
                Chef Note
              </strong>
              {ticket.special_instructions}
            </div>
          ) : null}
        </div>

        {/* Ticket Bump Footer */}
        <div className="border-t border-stone-800 bg-stone-950/60 p-3 flex gap-2">
          {ticket.status === "pending" && canAccept ? (
            <Button
              size="sm"
              className="w-full"
              loading={busyId === ticket.id}
              onClick={() => void handleOrderBump(ticket.id, "accepted")}
            >
              Accept Ticket
            </Button>
          ) : null}

          {ticket.status === "accepted" && canStartPrep ? (
            <Button
              size="sm"
              className="w-full bg-orange-600 hover:bg-orange-700"
              loading={busyId === ticket.id}
              onClick={() => void handleOrderBump(ticket.id, "preparing")}
            >
              Start Cooking
            </Button>
          ) : null}

          {ticket.status === "preparing" && canMarkReady ? (
            <Button
              size="sm"
              className="w-full bg-emerald-600 hover:bg-emerald-700"
              loading={busyId === ticket.id}
              onClick={() => void handleOrderBump(ticket.id, "ready")}
            >
              Mark Order Ready
            </Button>
          ) : null}

          {ticket.status === "ready" && canServe ? (
            <Button
              size="sm"
              variant="secondary"
              className="w-full bg-sky-600 hover:bg-sky-700 text-white"
              loading={busyId === ticket.id}
              onClick={() => void handleOrderBump(ticket.id, "served")}
            >
              Handed Over / Served
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="rounded-3xl bg-stone-950 p-4 sm:p-6 text-stone-100 space-y-5 min-h-[78vh]"
    >
      {/* KDS Top Command Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 pb-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EA580C] text-white">
            <ChefHat className="h-5 w-5" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl font-extrabold text-white">
                Kitchen Display System (KDS)
              </h1>
              <Badge
                className={
                  realtimeLive
                    ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
                    : "border-amber-500/40 bg-amber-500/20 text-amber-300"
                }
              >
                <Radio className="h-3 w-3" />
                {realtimeLive ? "Live Feed" : "Ready"}
              </Badge>
            </div>
            <p className="text-xs text-stone-400">
              Tap dishes to progress Queued → Cooking → Ready. Completing all
              dishes auto-bumps the ticket.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold cursor-pointer transition-colors ${
              soundEnabled
                ? "border-emerald-600/60 bg-emerald-950/60 text-emerald-300"
                : "border-stone-700 bg-stone-900 text-stone-400"
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
            {soundEnabled ? "Chime ON" : "Muted"}
          </button>

          <button
            type="button"
            onClick={() => {
              playKitchenAlertChime();
              setFlashAlert("Audio & Visual Kitchen Alert Test Active");
              setTimeout(() => setFlashAlert(null), 2500);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-900 px-3 text-xs font-semibold text-stone-200 hover:bg-stone-800 cursor-pointer"
          >
            <BellRing className="h-3.5 w-3.5 text-amber-400" />
            Test Alert
          </button>

          <button
            type="button"
            onClick={() => void fetchTickets()}
            disabled={refreshing}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-900 px-3 text-xs font-semibold text-stone-200 hover:bg-stone-800 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Sync
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-900 px-3 text-xs font-semibold text-stone-200 hover:bg-stone-800 cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
            {isFullscreen ? "Exit" : "Fullscreen"}
          </button>
        </div>
      </div>

      {/* Incoming Order Visual Alert Banner */}
      {flashAlert ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-orange-400 bg-orange-600 px-4 py-3 text-sm font-bold text-white shadow-lg animate-pulse">
          <BellRing className="h-5 w-5" />
          <span>{flashAlert}</span>
        </div>
      ) : null}

      {/* 3-Column Kitchen Pass */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Column 1: Incoming */}
        <section className="space-y-3">
          <div className="flex items-center justify-between rounded-xl bg-stone-900 px-3.5 py-2.5 border border-stone-800">
            <span className="font-display text-sm font-bold text-amber-400">
              1. Incoming Queue
            </span>
            <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-300">
              {columns.incoming.length}
            </span>
          </div>
          {columns.incoming.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-800 p-8 text-center text-xs text-stone-500">
              No incoming orders waiting
            </div>
          ) : (
            columns.incoming.map(renderTicketCard)
          )}
        </section>

        {/* Column 2: Preparing */}
        <section className="space-y-3">
          <div className="flex items-center justify-between rounded-xl bg-stone-900 px-3.5 py-2.5 border border-stone-800">
            <span className="font-display text-sm font-bold text-orange-400">
              2. In Preparation
            </span>
            <span className="rounded-full bg-orange-500/20 px-2.5 py-0.5 font-mono text-xs font-bold text-orange-300">
              {columns.preparing.length}
            </span>
          </div>
          {columns.preparing.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-800 p-8 text-center text-xs text-stone-500">
              No tickets currently cooking
            </div>
          ) : (
            columns.preparing.map(renderTicketCard)
          )}
        </section>

        {/* Column 3: Ready at Pass */}
        <section className="space-y-3">
          <div className="flex items-center justify-between rounded-xl bg-stone-900 px-3.5 py-2.5 border border-stone-800">
            <span className="font-display text-sm font-bold text-emerald-400">
              3. Ready at Pass
            </span>
            <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-300">
              {columns.ready.length}
            </span>
          </div>
          {columns.ready.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-800 p-8 text-center text-xs text-stone-500">
              Pass is clear
            </div>
          ) : (
            columns.ready.map(renderTicketCard)
          )}
        </section>
      </div>
    </div>
  );
}
