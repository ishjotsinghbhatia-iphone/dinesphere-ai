"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  X,
  Send,
  Languages,
  Plus,
  Minus,
  Check,
  CheckCircle2,
  Trash2,
  ShieldAlert,
  Loader2,
  Clock,
  ShoppingBag,
  UtensilsCrossed,
  Bike,
  ExternalLink,
  ReceiptText,
} from "lucide-react";
import {
  LANGUAGE_LABELS,
  STARTER_PROMPTS,
  type LanguageMode,
} from "@/lib/ai/language";
import type {
  HydratedCombo,
  HydratedOrderDraft,
  HydratedOrderDraftItem,
  HydratedRecommendation,
} from "@/lib/ai/types";
import type { OrderType, SupportedLanguage } from "@/types/domain";
import { useCart } from "@/components/customer/cart-provider";
import { formatINRCompact } from "@/lib/utils";
import { DietaryBadge, SpiceMeter } from "@/components/shared/culinary-badges";

interface PlacedOrderResult {
  id: string;
  order_number: string;
  status: string;
  grand_total: number;
  estimated_prep_minutes: number;
  invoice_id: string | null;
  invoice_number: string | null;
}

interface UiChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  detected_language?: SupportedLanguage;
  recommended_items?: HydratedRecommendation[];
  suggested_combos?: HydratedCombo[];
  order_draft?: HydratedOrderDraft | null;
  placed_order?: PlacedOrderResult | null;
  allergen_warning?: string | null;
  follow_up_prompts?: string[];
  used_fallback?: boolean;
}

interface ActiveTableInfo {
  id: string;
  table_number: string;
  label: string | null;
}

const LANGUAGE_OPTIONS: LanguageMode[] = ["auto", "en", "hi", "hinglish", "pa"];
const GUEST_STORAGE_KEY = "dinesphere_chat_guest_v1";

function ChatOrderConfirmationCard({
  draft,
  placedOrder,
  activeTable,
  defaultName,
  defaultPhone,
  onOrderPlaced,
  onCloseDrawer,
}: {
  draft: HydratedOrderDraft;
  placedOrder?: PlacedOrderResult | null;
  activeTable: ActiveTableInfo | null;
  defaultName: string;
  defaultPhone: string;
  onOrderPlaced: (result: PlacedOrderResult, guestName: string, guestPhone: string) => void;
  onCloseDrawer: () => void;
}) {
  const [items, setItems] = useState<HydratedOrderDraftItem[]>(draft.items);
  const [orderType, setOrderType] = useState<OrderType>(() => {
    if (draft.order_type_hint === "dine_in" && activeTable) return "dine_in";
    if (draft.order_type_hint === "delivery") return "delivery";
    if (draft.order_type_hint === "takeaway") return "takeaway";
    return activeTable ? "dine_in" : "takeaway";
  });
  const [customerName, setCustomerName] = useState(defaultName);
  const [customerPhone, setCustomerPhone] = useState(defaultPhone);
  const [notes, setNotes] = useState(draft.special_instructions ?? "");
  const [addressLine1, setAddressLine1] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [postalCode, setPostalCode] = useState("560038");
  const [placing, setPlacing] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);

  // Sync default name/phone if profile loads right after card mounts
  useEffect(() => {
    if (!customerName && defaultName) setCustomerName(defaultName);
  }, [defaultName, customerName]);

  useEffect(() => {
    if (!customerPhone && defaultPhone) setCustomerPhone(defaultPhone);
  }, [defaultPhone, customerPhone]);

  if (placedOrder) {
    return (
      <div className="w-full rounded-2xl border border-emerald-300 bg-emerald-50/90 p-3.5 space-y-2.5 shadow-xs">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0" />
            <div>
              <p className="text-xs font-extrabold text-emerald-950">
                Order Placed & Sent to Kitchen!
              </p>
              <p className="font-mono text-[11px] font-semibold text-emerald-800">
                {placedOrder.order_number}
              </p>
            </div>
          </div>
          <span className="tabular-price text-sm font-extrabold text-emerald-950">
            {formatINRCompact(placedOrder.grand_total)}
          </span>
        </div>

        <p className="text-[11px] text-emerald-900">
          Estimated prep time: ~{placedOrder.estimated_prep_minutes} mins. Your
          order is now live in the kitchen queue.
        </p>

        <div className="flex flex-wrap gap-2 pt-0.5">
          <Link
            href={`/orders/${placedOrder.id}`}
            onClick={onCloseDrawer}
            className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800"
          >
            Track Live Order
            <ExternalLink className="h-3 w-3" />
          </Link>
          {placedOrder.invoice_id ? (
            <Link
              href={`/invoices/${placedOrder.invoice_id}`}
              onClick={onCloseDrawer}
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
            >
              <ReceiptText className="h-3 w-3" />
              GST Receipt
            </Link>
          ) : null}
        </div>
      </div>
    );
  }

  if (dismissed || items.length === 0) {
    return null;
  }

  const subtotal = items.reduce((s, it) => s + it.base_price * it.quantity, 0);
  const estGst = Math.round(subtotal * 0.05 * 100) / 100;
  const deliveryFee = orderType === "delivery" && subtotal < 499 ? 40 : 0;
  const estTotal = Math.round((subtotal + estGst + deliveryFee) * 100) / 100;

  function updateQty(itemId: string, delta: number) {
    setItems((prev) =>
      prev
        .map((it) =>
          it.item_id === itemId
            ? { ...it, quantity: Math.min(25, it.quantity + delta) }
            : it
        )
        .filter((it) => it.quantity > 0)
    );
  }

  async function handleConfirmOrder(e: React.FormEvent) {
    e.preventDefault();
    setOrderError(null);

    const cleanName = customerName.trim();
    if (cleanName.length < 2) {
      setOrderError("Please enter your name (at least 2 characters) to place the order.");
      return;
    }

    if (orderType === "dine_in" && !activeTable) {
      setOrderError(
        "Scan your table QR code for Dine-In, or choose Takeaway / Delivery."
      );
      return;
    }

    if (orderType === "delivery" && addressLine1.trim().length < 5) {
      setOrderError("Please enter your delivery street address.");
      return;
    }

    setPlacing(true);
    try {
      const idempotencyKey = `aichat-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 10)}`;

      const res = await fetch("/api/v1/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_type: orderType,
          customer_name: cleanName,
          customer_phone: customerPhone.trim() || undefined,
          items: items.map((it) => ({
            menu_item_id: it.item_id,
            variant_id: null,
            addon_ids: [],
            quantity: it.quantity,
            customisation_notes: it.notes || undefined,
          })),
          special_instructions: notes.trim() || undefined,
          delivery_address:
            orderType === "delivery"
              ? {
                  address_line1: addressLine1.trim(),
                  city: city.trim() || "Bengaluru",
                  postal_code: postalCode.trim() || "560038",
                }
              : undefined,
          idempotency_key: idempotencyKey,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json?.data?.order) {
        throw new Error(
          json?.error?.message ?? "Could not place your order. Please try again."
        );
      }

      const ord = json.data.order;
      const inv = json.data.invoice ?? null;

      onOrderPlaced(
        {
          id: String(ord.id),
          order_number: String(ord.order_number),
          status: String(ord.status),
          grand_total: Number(ord.grand_total),
          estimated_prep_minutes: Number(ord.estimated_prep_minutes ?? 12),
          invoice_id: inv?.id ? String(inv.id) : null,
          invoice_number: inv?.invoice_number ? String(inv.invoice_number) : null,
        },
        cleanName,
        customerPhone.trim()
      );
    } catch (err) {
      setOrderError(
        err instanceof Error ? err.message : "Order placement failed."
      );
    } finally {
      setPlacing(false);
    }
  }

  return (
    <form
      onSubmit={(e) => void handleConfirmOrder(e)}
      className="w-full rounded-2xl border-2 border-orange-300 bg-white p-3.5 space-y-3 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-2">
        <div className="flex items-center gap-1.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-orange-100 text-[#C2410C]">
            <ShoppingBag className="h-3.5 w-3.5" />
          </span>
          <span className="text-xs font-extrabold text-stone-900">
            Review & Confirm Order
          </span>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="text-[11px] font-medium text-stone-400 hover:text-stone-700 cursor-pointer"
        >
          Cancel
        </button>
      </div>

      {/* Order Type Pills */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => setOrderType("takeaway")}
          className={`flex items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
            orderType === "takeaway"
              ? "border-[#C2410C] bg-orange-50 text-[#C2410C]"
              : "border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100"
          }`}
        >
          <ShoppingBag className="h-3 w-3" />
          Takeaway
        </button>
        <button
          type="button"
          onClick={() => setOrderType("dine_in")}
          disabled={!activeTable}
          title={
            activeTable
              ? `Seated at ${activeTable.table_number}`
              : "Scan a table QR code to enable Dine-In"
          }
          className={`flex items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
            orderType === "dine_in"
              ? "border-[#C2410C] bg-orange-50 text-[#C2410C] cursor-pointer"
              : activeTable
              ? "border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100 cursor-pointer"
              : "border-stone-200 bg-stone-50 text-stone-400 opacity-60 cursor-not-allowed"
          }`}
        >
          <UtensilsCrossed className="h-3 w-3" />
          {activeTable ? activeTable.table_number : "Dine-In"}
        </button>
        <button
          type="button"
          onClick={() => setOrderType("delivery")}
          className={`flex items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
            orderType === "delivery"
              ? "border-[#C2410C] bg-orange-50 text-[#C2410C]"
              : "border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100"
          }`}
        >
          <Bike className="h-3 w-3" />
          Delivery
        </button>
      </div>

      {/* Draft Items with Quantity Stepper */}
      <div className="space-y-2">
        {items.map((it) => (
          <div
            key={it.item_id}
            className="flex items-center justify-between gap-2 rounded-xl bg-stone-50 px-2.5 py-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <DietaryBadge type={it.dietary_type} showLabel={false} />
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-stone-900">
                  {it.name}
                </p>
                <p className="tabular-price text-[11px] text-stone-500">
                  {formatINRCompact(it.base_price)} each
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                aria-label={`Decrease ${it.name}`}
                onClick={() => updateQty(it.item_id, -1)}
                className="flex h-6 w-6 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span className="w-5 text-center text-xs font-bold text-stone-900">
                {it.quantity}
              </span>
              <button
                type="button"
                aria-label={`Increase ${it.name}`}
                onClick={() => updateQty(it.item_id, 1)}
                className="flex h-6 w-6 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Customer Details */}
      <div className="grid grid-cols-2 gap-2">
        <input
          type="text"
          required
          minLength={2}
          maxLength={80}
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
          placeholder="Your name *"
          className="h-8 rounded-lg border border-stone-300 bg-white px-2.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#C2410C] focus:outline-none"
        />
        <input
          type="tel"
          value={customerPhone}
          onChange={(e) => setCustomerPhone(e.target.value)}
          placeholder="Phone (optional)"
          className="h-8 rounded-lg border border-stone-300 bg-white px-2.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#C2410C] focus:outline-none"
        />
      </div>

      {orderType === "delivery" ? (
        <div className="space-y-1.5">
          <input
            type="text"
            required
            value={addressLine1}
            onChange={(e) => setAddressLine1(e.target.value)}
            placeholder="Flat / Street address *"
            className="h-8 w-full rounded-lg border border-stone-300 bg-white px-2.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#C2410C] focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City"
              className="h-8 rounded-lg border border-stone-300 bg-white px-2.5 text-xs text-stone-900 focus:border-[#C2410C] focus:outline-none"
            />
            <input
              type="text"
              required
              pattern="[0-9]{6}"
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              placeholder="6-digit PIN"
              className="h-8 rounded-lg border border-stone-300 bg-white px-2.5 text-xs text-stone-900 focus:border-[#C2410C] focus:outline-none"
            />
          </div>
        </div>
      ) : null}

      <input
        type="text"
        maxLength={250}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Special instructions (e.g., less sugar, extra hot)..."
        className="h-8 w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 text-xs text-stone-800 placeholder:text-stone-400 focus:border-[#C2410C] focus:bg-white focus:outline-none"
      />

      {/* Price Summary */}
      <div className="rounded-xl bg-orange-50/70 px-3 py-2 text-[11px] text-stone-700 space-y-0.5">
        <div className="flex justify-between">
          <span>Items Subtotal</span>
          <span className="tabular-price font-medium">
            {formatINRCompact(subtotal)}
          </span>
        </div>
        <div className="flex justify-between">
          <span>GST (5%)</span>
          <span className="tabular-price font-medium">
            {formatINRCompact(estGst)}
          </span>
        </div>
        {deliveryFee > 0 ? (
          <div className="flex justify-between">
            <span>Delivery Fee</span>
            <span className="tabular-price font-medium">
              {formatINRCompact(deliveryFee)}
            </span>
          </div>
        ) : null}
        <div className="flex justify-between border-t border-orange-200/80 pt-1 text-xs font-extrabold text-stone-950">
          <span>Payable Total</span>
          <span className="tabular-price text-[#C2410C]">
            {formatINRCompact(estTotal)}
          </span>
        </div>
      </div>

      {orderError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] text-red-700">
          {orderError}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={placing}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C2410C] px-3 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#9A3412] disabled:opacity-60 cursor-pointer transition-colors"
      >
        {placing ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Placing Order...
          </>
        ) : (
          <>
            <Check className="h-3.5 w-3.5" />
            Confirm & Place Order • {formatINRCompact(estTotal)}
          </>
        )}
      </button>
    </form>
  );
}

export function AiFoodAssistant({
  enabled,
  restaurantName,
}: {
  enabled: boolean;
  restaurantName: string;
}) {
  const { items: cartItems, addItem, setDrawerOpen } = useCart();
  const [open, setOpen] = useState(false);
  const [languageMode, setLanguageMode] = useState<LanguageMode>("auto");
  const [activeLang, setActiveLang] = useState<SupportedLanguage>("en");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<UiChatMessage[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const [activeTable, setActiveTable] = useState<ActiveTableInfo | null>(null);
  const [defaultName, setDefaultName] = useState("");
  const [defaultPhone, setDefaultPhone] = useState("");

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || historyLoaded) return;
    setHistoryLoaded(true);

    // Load remembered guest name/phone from localStorage
    try {
      const saved = window.localStorage.getItem(GUEST_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { name?: string; phone?: string };
        if (parsed.name) setDefaultName(parsed.name);
        if (parsed.phone) setDefaultPhone(parsed.phone);
      }
    } catch {
      // Ignore storage access errors
    }

    // Load active QR table session + logged-in customer profile + conversation history
    fetch("/api/v1/tables/session")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.data?.active && json.data.table) {
          setActiveTable(json.data.table as ActiveTableInfo);
        }
      })
      .catch(() => {});

    fetch("/api/v1/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.data?.actor?.fullName) {
          setDefaultName((prev) => prev || String(json.data.actor.fullName));
        }
      })
      .catch(() => {});

    fetch("/api/v1/ai/conversations")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!json?.data) return;
        if (json.data.conversation?.id) {
          setConversationId(json.data.conversation.id);
          if (json.data.conversation.preferred_language) {
            setActiveLang(json.data.conversation.preferred_language);
          }
        }
        if (Array.isArray(json.data.messages) && json.data.messages.length > 0) {
          setMessages(
            json.data.messages.map(
              (m: {
                id: string;
                role: "user" | "assistant";
                content: string;
                detected_language?: SupportedLanguage;
                used_fallback?: boolean;
                structured_payload?: {
                  recommended_items?: HydratedRecommendation[];
                  suggested_combos?: HydratedCombo[];
                  order_draft?: HydratedOrderDraft | null;
                  allergen_warning?: string | null;
                  follow_up_prompts?: string[];
                } | null;
              }) => ({
                id: m.id,
                role: m.role,
                content: m.content,
                detected_language: m.detected_language,
                used_fallback: m.used_fallback,
                recommended_items: m.structured_payload?.recommended_items ?? [],
                suggested_combos: m.structured_payload?.suggested_combos ?? [],
                order_draft: m.structured_payload?.order_draft ?? null,
                allergen_warning: m.structured_payload?.allergen_warning ?? null,
                follow_up_prompts: m.structured_payload?.follow_up_prompts ?? [],
              })
            )
          );
        }
      })
      .catch(() => {});
  }, [open, historyLoaded]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending, open]);

  if (!enabled) return null;

  const starterLanguage: SupportedLanguage =
    languageMode === "auto" ? activeLang : languageMode;

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setError(null);
    setInput("");
    const tempUserId = `user-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: tempUserId, role: "user", content: trimmed },
    ]);
    setSending(true);

    try {
      const res = await fetch("/api/v1/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          language_mode: languageMode,
          conversation_id: conversationId,
          cart_item_ids: cartItems.map((c) => c.menuItemId),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.data) {
        throw new Error(
          json?.error?.message ?? "Zaika AI could not respond right now."
        );
      }

      const data = json.data;
      if (data.conversation_id) setConversationId(data.conversation_id);
      if (data.detected_language) setActiveLang(data.detected_language);

      setMessages((prev) => [
        ...prev,
        {
          id: `asst-${Date.now()}`,
          role: "assistant",
          content: data.reply_text,
          detected_language: data.detected_language,
          recommended_items: data.recommended_items ?? [],
          suggested_combos: data.suggested_combos ?? [],
          order_draft: data.order_draft ?? null,
          allergen_warning: data.allergen_warning ?? null,
          follow_up_prompts: data.follow_up_prompts ?? [],
          used_fallback: Boolean(data.used_fallback),
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Network issue connecting to Zaika AI."
      );
    } finally {
      setSending(false);
    }
  }

  function handleAddRecommended(rec: HydratedRecommendation) {
    addItem({
      menuItemId: rec.item_id,
      slug: rec.slug,
      name: rec.name,
      imageUrl: rec.image_url,
      dietaryType: rec.dietary_type,
      variantId: null,
      variantName: null,
      addons: [],
      unitPrice: rec.base_price,
      quantity: 1,
      notes: "",
    });
    setAddedIds((prev) => new Set(prev).add(rec.item_id));
    setTimeout(() => {
      setAddedIds((prev) => {
        const next = new Set(prev);
        next.delete(rec.item_id);
        return next;
      });
    }, 1800);
  }

  function handleQuickOrderRecommended(rec: HydratedRecommendation) {
    const gst = Math.round(rec.base_price * 0.05 * 100) / 100;
    const draft: HydratedOrderDraft = {
      items: [
        {
          item_id: rec.item_id,
          slug: rec.slug,
          name: rec.name,
          image_url: rec.image_url,
          dietary_type: rec.dietary_type,
          base_price: rec.base_price,
          quantity: 1,
          prep_time_minutes: rec.prep_time_minutes,
        },
      ],
      subtotal: rec.base_price,
      estimated_tax: gst,
      estimated_total: Math.round((rec.base_price + gst) * 100) / 100,
      estimated_prep_minutes: rec.prep_time_minutes,
      order_type_hint: activeTable ? "dine_in" : "takeaway",
    };

    setMessages((prev) => [
      ...prev,
      {
        id: `draft-${Date.now()}`,
        role: "assistant",
        content: `Ready to order ${rec.name} (${formatINRCompact(rec.base_price)})! Review the details below and tap Confirm & Place Order.`,
        order_draft: draft,
      },
    ]);
  }

  function handleAddCombo(combo: HydratedCombo) {
    for (const item of combo.items) {
      handleAddRecommended(item);
    }
    setDrawerOpen(true);
  }

  function handleOrderPlaced(
    msgId: string,
    result: PlacedOrderResult,
    guestName: string,
    guestPhone: string
  ) {
    setDefaultName(guestName);
    setDefaultPhone(guestPhone);
    try {
      window.localStorage.setItem(
        GUEST_STORAGE_KEY,
        JSON.stringify({ name: guestName, phone: guestPhone })
      );
    } catch {
      // Ignore storage access errors
    }

    setMessages((prev) => [
      ...prev.map((m) =>
        m.id === msgId ? { ...m, placed_order: result } : m
      ),
      {
        id: `confirmed-${Date.now()}`,
        role: "assistant",
        content:
          activeLang === "hi"
            ? `आपका ऑर्डर ${result.order_number} सफलतापूर्वक कन्फर्म हो गया है! कुल राशि ${formatINRCompact(result.grand_total)}। आप ऊपर 'Track Live Order' पर टैप करके लाइव स्टेटस देख सकते हैं।`
            : activeLang === "pa"
            ? `ਤੁਹਾਡਾ ਆਰਡਰ ${result.order_number} ਸਫਲਤਾਪੂਰਵਕ ਕਨਫਰਮ ਹੋ ਗਿਆ ਹੈ! ਕੁੱਲ ਰਕਮ ${formatINRCompact(result.grand_total)}। ਤੁਸੀਂ 'Track Live Order' 'ਤੇ ਟੈਪ ਕਰਕੇ ਲਾਈਵ ਸਟੇਟਸ ਵੇਖ ਸਕਦੇ ਹੋ।`
            : activeLang === "hinglish"
            ? `Badhai ho! Aapka order ${result.order_number} confirm ho gaya hai (${formatINRCompact(result.grand_total)}). Kitchen ne receive kar liya hai — upar 'Track Live Order' tap karke live status dekho!`
            : `Your order ${result.order_number} is confirmed (${formatINRCompact(result.grand_total)}) and sent straight to the kitchen! Tap Track Live Order above anytime to watch preparation updates.`,
      },
    ]);
  }

  async function handleClearChat() {
    if (conversationId) {
      await fetch(`/api/v1/ai/conversations/${conversationId}`, {
        method: "DELETE",
      }).catch(() => {});
    }
    setConversationId(null);
    setMessages([]);
    setError(null);
  }

  return (
    <>
      {/* Floating Launcher Button */}
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Zaika AI Food Assistant"
          className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#C2410C] to-[#EA580C] px-4 py-3 text-sm font-bold text-white shadow-lg shadow-orange-900/25 hover:scale-[1.03] active:scale-[0.98] transition-transform cursor-pointer"
        >
          <Sparkles className="h-4 w-4 animate-pulse" />
          <span>Ask Zaika AI</span>
        </button>
      ) : null}

      {/* Chat Drawer / Panel */}
      {open ? (
        <div className="fixed inset-x-3 bottom-20 top-16 md:inset-x-auto md:bottom-6 md:right-6 md:top-auto md:h-[640px] md:w-[430px] z-50 flex flex-col overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-2xl">
          {/* Header */}
          <div className="bg-[#1C1917] px-4 py-3.5 text-white space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#EA580C] to-amber-500 text-white">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="font-display text-sm font-bold leading-tight">
                    Zaika AI Food Concierge
                  </h2>
                  <p className="text-[11px] text-stone-400">
                    {restaurantName} • Ask & Order in Chat
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {messages.length > 0 ? (
                  <button
                    type="button"
                    title="Clear conversation"
                    onClick={() => void handleClearChat()}
                    className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-800 hover:text-white cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : null}
                <button
                  type="button"
                  aria-label="Close AI Assistant"
                  onClick={() => setOpen(false)}
                  className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-800 hover:text-white cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Language Selector Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <Languages className="h-3.5 w-3.5 text-orange-400 shrink-0" />
              {LANGUAGE_OPTIONS.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setLanguageMode(mode);
                    if (mode !== "auto") setActiveLang(mode);
                  }}
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                    languageMode === mode
                      ? "bg-[#EA580C] text-white"
                      : "bg-stone-800 text-stone-300 hover:bg-stone-700"
                  }`}
                >
                  {LANGUAGE_LABELS[mode]}
                </button>
              ))}
            </div>
          </div>

          {/* Conversation Body */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto bg-[#FAF7F2] p-4 space-y-4"
          >
            {messages.length === 0 ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-stone-200 bg-white p-4 text-xs text-stone-700 space-y-2 shadow-xs">
                  <p className="font-display text-sm font-bold text-stone-900">
                    Namaste! Sat Sri Akal! 👋
                  </p>
                  <p className="leading-relaxed">
                    Ask for dish recommendations OR place an order directly in
                    chat (e.g., <em>&ldquo;Place a cold coffee order for me&rdquo;</em>) in{" "}
                    <strong>English, Hindi, Hinglish, or Punjabi</strong>. Every
                    order is confirmed by you before going to the kitchen.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                    Try Asking ({LANGUAGE_LABELS[starterLanguage]})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {STARTER_PROMPTS[starterLanguage].map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="rounded-xl border border-orange-200 bg-white px-3 py-2 text-left text-xs font-medium text-stone-800 hover:border-[#C2410C] hover:bg-orange-50 transition-colors cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === "user" ? "items-end" : "items-start"
                  } space-y-2`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-[#1C1917] text-white rounded-br-sm"
                        : "border border-stone-200 bg-white text-stone-800 rounded-bl-sm shadow-xs"
                    }`}
                  >
                    <p>{msg.content}</p>
                    {msg.used_fallback ? (
                      <span className="mt-1.5 inline-block text-[10px] font-medium text-stone-400">
                        Powered by Live Menu Smart Engine
                      </span>
                    ) : null}
                  </div>

                  {/* In-Chat Order Confirmation / Placed Receipt Card */}
                  {msg.order_draft ? (
                    <ChatOrderConfirmationCard
                      draft={msg.order_draft}
                      placedOrder={msg.placed_order}
                      activeTable={activeTable}
                      defaultName={defaultName}
                      defaultPhone={defaultPhone}
                      onOrderPlaced={(result, guestName, guestPhone) =>
                        handleOrderPlaced(msg.id, result, guestName, guestPhone)
                      }
                      onCloseDrawer={() => setOpen(false)}
                    />
                  ) : null}

                  {/* Allergen Warning */}
                  {msg.allergen_warning ? (
                    <div className="flex items-start gap-2 max-w-[92%] rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-[11px] text-amber-950">
                      <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>{msg.allergen_warning}</span>
                    </div>
                  ) : null}

                  {/* Recommended Dish Cards */}
                  {msg.recommended_items && msg.recommended_items.length > 0 ? (
                    <div className="w-full space-y-2">
                      {msg.recommended_items.map((rec) => {
                        const justAdded = addedIds.has(rec.item_id);
                        return (
                          <div
                            key={rec.item_id}
                            className="flex gap-3 rounded-2xl border border-stone-200 bg-white p-2.5 shadow-xs"
                          >
                            {rec.image_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={rec.image_url}
                                alt={rec.name}
                                className="h-16 w-16 shrink-0 rounded-xl object-cover bg-stone-100"
                              />
                            ) : null}
                            <div className="flex-1 min-w-0 space-y-1">
                              <div className="flex items-center justify-between gap-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <DietaryBadge
                                    type={rec.dietary_type}
                                    showLabel={false}
                                  />
                                  <Link
                                    href={`/menu/${rec.slug}`}
                                    onClick={() => setOpen(false)}
                                    className="truncate text-xs font-bold text-stone-900 hover:text-[#C2410C]"
                                  >
                                    {rec.name}
                                  </Link>
                                </div>
                                <span className="tabular-price text-xs font-extrabold text-stone-900 shrink-0">
                                  {formatINRCompact(rec.base_price)}
                                </span>
                              </div>

                              <p className="text-[11px] text-stone-600 line-clamp-2">
                                {rec.reason}
                              </p>

                              <div className="flex items-center justify-between gap-2 pt-0.5">
                                <div className="flex items-center gap-2 text-[10px] text-stone-500">
                                  <SpiceMeter level={rec.spice_level} />
                                  <span className="inline-flex items-center gap-0.5">
                                    <Clock className="h-3 w-3" />
                                    {rec.prep_time_minutes}m
                                  </span>
                                </div>

                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleQuickOrderRecommended(rec)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-[#C2410C] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#9A3412] transition-colors cursor-pointer"
                                  >
                                    Order
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleAddRecommended(rec)}
                                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                                      justAdded
                                        ? "bg-emerald-600 text-white"
                                        : "bg-orange-50 text-[#C2410C] hover:bg-orange-100"
                                    }`}
                                  >
                                    {justAdded ? (
                                      <>
                                        <Check className="h-3 w-3" />
                                        Added
                                      </>
                                    ) : (
                                      <>
                                        <Plus className="h-3 w-3" />
                                        Cart
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}

                  {/* Suggested Combos */}
                  {msg.suggested_combos && msg.suggested_combos.length > 0 ? (
                    <div className="w-full space-y-2">
                      {msg.suggested_combos.map((combo, idx) => (
                        <div
                          key={idx}
                          className="rounded-2xl border border-orange-200 bg-orange-50/70 p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-stone-900">
                              Combo: {combo.title}
                            </span>
                            <span className="tabular-price text-xs font-extrabold text-[#C2410C]">
                              {formatINRCompact(combo.total_price)}
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-600">
                            {combo.reason}
                          </p>
                          <button
                            type="button"
                            onClick={() => handleAddCombo(combo)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#C2410C] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#9A3412] cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            Add Combo to Cart
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {/* Follow-up Chips */}
                  {msg.role === "assistant" &&
                  msg.follow_up_prompts &&
                  msg.follow_up_prompts.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {msg.follow_up_prompts.map((fp) => (
                        <button
                          key={fp}
                          type="button"
                          onClick={() => void sendMessage(fp)}
                          className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:border-[#C2410C] hover:text-[#C2410C] cursor-pointer"
                        >
                          {fp}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))
            )}

            {sending ? (
              <div className="flex items-center gap-2 text-xs text-stone-500">
                <Loader2 className="h-4 w-4 animate-spin text-[#C2410C]" />
                <span>Checking live menu & preparing your response...</span>
              </div>
            ) : null}

            {error ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {error}
              </div>
            ) : null}
          </div>

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="flex items-center gap-2 border-t border-stone-200 bg-white p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                starterLanguage === "hi"
                  ? "ऑर्डर करें या पूछें (जैसे एक कोल्ड कॉफी ऑर्डर करो)..."
                  : starterLanguage === "pa"
                  ? "ਆਰਡਰ ਕਰੋ ਜਾਂ ਪੁੱਛੋ (ਜਿਵੇਂ ਇੱਕ ਕੋਲਡ ਕੌਫੀ ਆਰਡਰ ਕਰੋ)..."
                  : starterLanguage === "hinglish"
                  ? "Order karo ya poocho (e.g., ek cold coffee order kar do)..."
                  : "Ask or order (e.g., Place a coffee order for me)..."
              }
              maxLength={600}
              className="h-10 flex-1 rounded-xl border border-stone-300 bg-stone-50 px-3 text-xs sm:text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#C2410C] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C2410C] text-white hover:bg-[#9A3412] disabled:opacity-45 cursor-pointer"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      ) : null}
    </>
  );
}
