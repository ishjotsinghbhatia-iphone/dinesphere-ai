"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Store,
  ShoppingBag,
  Bike,
  QrCode,
  Tag,
  CheckCircle2,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { useCart } from "@/components/customer/cart-provider";
import type { OrderPricingBreakdown } from "@/lib/billing/calculator";
import type { OrderType, RestaurantSettings } from "@/types/domain";
import { formatINR } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";

export function CheckoutClient({
  settings,
  defaultName = "",
}: {
  settings: RestaurantSettings;
  defaultName?: string;
}) {
  const router = useRouter();
  const { items, activeTable, clearCart } = useCart();

  const [orderType, setOrderType] = useState<OrderType>(
    activeTable && settings.dine_in_enabled
      ? "dine_in"
      : settings.takeaway_enabled
      ? "takeaway"
      : "delivery"
  );
  const [customerName, setCustomerName] = useState(defaultName);
  const [customerPhone, setCustomerPhone] = useState("");
  const [specialInstructions, setSpecialInstructions] = useState("");

  // Delivery address fields
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [landmark, setLandmark] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [postalCode, setPostalCode] = useState("560038");

  // Coupon & Server Pricing
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponMessage, setCouponMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [pricing, setPricing] = useState<OrderPricingBreakdown | null>(null);
  const [pricingLoading, setPricingLoading] = useState(false);
  const [pricingError, setPricingError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string>(
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `ord-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );

  // Switch default to dine_in automatically when QR table session finishes loading
  useEffect(() => {
    if (activeTable && settings.dine_in_enabled) {
      setOrderType("dine_in");
    }
  }, [activeTable, settings.dine_in_enabled]);

  const apiItemsPayload = useMemo(
    () =>
      items.map((i) => ({
        menu_item_id: i.menuItemId,
        variant_id: i.variantId,
        addon_ids: i.addons.map((a) => a.id),
        quantity: i.quantity,
        customisation_notes: i.notes || null,
      })),
    [items]
  );

  // Recompute authoritative totals from server whenever cart, orderType, or coupon changes
  useEffect(() => {
    if (apiItemsPayload.length === 0) {
      setPricing(null);
      return;
    }

    let cancelled = false;
    setPricingLoading(true);
    setPricingError(null);

    fetch("/api/v1/pricing/calculate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        order_type: orderType,
        items: apiItemsPayload,
        coupon_code: appliedCoupon,
      }),
    })
      .then(async (res) => {
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok || !json.data) {
          setPricing(null);
          setPricingError(
            json?.error?.message ?? "Unable to calculate live bill."
          );
        } else {
          setPricing(json.data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPricingError("Network error while calculating server totals.");
        }
      })
      .finally(() => {
        if (!cancelled) setPricingLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [apiItemsPayload, orderType, appliedCoupon]);

  async function handleApplyCoupon() {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setCouponMessage(null);

    const res = await fetch("/api/v1/coupons/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        order_type: orderType,
        subtotal: pricing?.subtotal ?? 0,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.data) {
      setCouponMessage({
        type: "err",
        text: json?.error?.message ?? "Coupon is not valid for this order.",
      });
      return;
    }

    setAppliedCoupon(json.data.code);
    setCouponMessage({
      type: "ok",
      text: `${json.data.code} applied — saving ${formatINR(
        json.data.discount_amount
      )}!`,
    });
  }

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    if (orderType === "dine_in" && !activeTable) {
      setSubmitError(
        "Scan the QR code on your dining table to place a dine-in order, or choose Takeaway / Delivery."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_type: orderType,
          customer_name: customerName.trim(),
          customer_phone: customerPhone.trim() || null,
          items: apiItemsPayload,
          coupon_code: appliedCoupon,
          special_instructions: specialInstructions.trim() || null,
          delivery_address:
            orderType === "delivery"
              ? {
                  address_line1: addressLine1.trim(),
                  address_line2: addressLine2.trim() || null,
                  landmark: landmark.trim() || null,
                  city: city.trim(),
                  postal_code: postalCode.trim(),
                }
              : null,
          idempotency_key: idempotencyKeyRef.current,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.data?.order?.id) {
        throw new Error(json?.error?.message ?? "Failed to place order.");
      }

      clearCart();
      router.push(`/orders/${json.data.order.id}`);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Could not place order."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (items.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center space-y-3">
          <p className="font-display text-lg font-bold text-stone-900">
            No items in cart to check out
          </p>
          <Link href="/menu">
            <Button>Browse Menu</Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={handlePlaceOrder} className="grid gap-6 lg:grid-cols-12">
      {/* Left: Order Type, Guest Details & Delivery */}
      <div className="lg:col-span-7 space-y-5">
        <Card>
          <CardHeader>
            <CardTitle>1. Choose Order Mode</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-3 gap-2.5">
              {settings.dine_in_enabled ? (
                <button
                  type="button"
                  onClick={() => setOrderType("dine_in")}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                    orderType === "dine_in"
                      ? "border-[#C2410C] bg-orange-50 text-[#C2410C]"
                      : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                  }`}
                >
                  <Store className="h-5 w-5" />
                  <span>Dine-in</span>
                </button>
              ) : null}

              {settings.takeaway_enabled ? (
                <button
                  type="button"
                  onClick={() => setOrderType("takeaway")}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                    orderType === "takeaway"
                      ? "border-[#C2410C] bg-orange-50 text-[#C2410C]"
                      : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                  }`}
                >
                  <ShoppingBag className="h-5 w-5" />
                  <span>Takeaway</span>
                </button>
              ) : null}

              {settings.delivery_enabled ? (
                <button
                  type="button"
                  onClick={() => setOrderType("delivery")}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                    orderType === "delivery"
                      ? "border-[#C2410C] bg-orange-50 text-[#C2410C]"
                      : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                  }`}
                >
                  <Bike className="h-5 w-5" />
                  <span>Delivery</span>
                </button>
              ) : null}
            </div>

            {orderType === "dine_in" ? (
              activeTable ? (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                  <QrCode className="h-4 w-4 text-emerald-700 shrink-0" />
                  <span>
                    Verified via Table QR:{" "}
                    <strong>
                      {activeTable.table_number} ({activeTable.zone})
                    </strong>
                  </span>
                </div>
              ) : (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    No QR table session detected. Scan the QR tent card on your
                    table to order Dine-in, or switch to Takeaway / Delivery.
                  </span>
                </div>
              )
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>2. Guest Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="chk-name">Your Name *</Label>
                <Input
                  id="chk-name"
                  required
                  placeholder="Aarav Sharma"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="chk-phone">Mobile Number</Label>
                <Input
                  id="chk-phone"
                  placeholder="+91 98765 43210"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                />
              </div>
            </div>

            {orderType === "delivery" ? (
              <div className="space-y-3 border-t border-stone-100 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Delivery Address
                </p>
                <div className="space-y-1.5">
                  <Label htmlFor="addr-1">Flat / House No., Building, Street *</Label>
                  <Input
                    id="addr-1"
                    required
                    value={addressLine1}
                    onChange={(e) => setAddressLine1(e.target.value)}
                    placeholder="Flat 402, Palm Grove Residency, 100ft Road"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="addr-2">Area / Locality</Label>
                    <Input
                      id="addr-2"
                      value={addressLine2}
                      onChange={(e) => setAddressLine2(e.target.value)}
                      placeholder="Indiranagar"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="addr-land">Landmark</Label>
                    <Input
                      id="addr-land"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder="Near CMH Metro"
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="addr-city">City *</Label>
                    <Input
                      id="addr-city"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="addr-pin">PIN Code (6 digits) *</Label>
                    <Input
                      id="addr-pin"
                      required
                      pattern="[0-9]{6}"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="chk-notes">Order Instructions (optional)</Label>
              <Textarea
                id="chk-notes"
                placeholder="Any kitchen or packaging instructions..."
                value={specialInstructions}
                onChange={(e) => setSpecialInstructions(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Right: Coupon & Server-Authoritative Bill */}
      <div className="lg:col-span-5 space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Tag className="h-4 w-4 text-[#C2410C]" />
              Apply Coupon Code
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <div className="flex gap-2">
              <Input
                placeholder="e.g. WELCOME15, CHAI50"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
              />
              {appliedCoupon ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setAppliedCoupon(null);
                    setCouponInput("");
                    setCouponMessage(null);
                  }}
                >
                  Remove
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleApplyCoupon}
                >
                  Apply
                </Button>
              )}
            </div>
            {couponMessage ? (
              <p
                className={`text-xs font-medium ${
                  couponMessage.type === "ok"
                    ? "text-emerald-700"
                    : "text-red-600"
                }`}
              >
                {couponMessage.text}
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>Server-Verified Bill</span>
              {pricingLoading ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#C2410C]" />
              ) : null}
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-3 text-sm">
            {pricingError ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                {pricingError}
              </div>
            ) : pricing ? (
              <>
                <div className="space-y-1.5 border-b border-stone-100 pb-3 text-xs">
                  {pricing.lines.map((line, i) => (
                    <div key={i} className="flex justify-between gap-2">
                      <span className="text-stone-700">
                        {line.quantity}× {line.item_name}
                        {line.variant_name ? ` (${line.variant_name})` : ""}
                      </span>
                      <span className="tabular-price font-medium text-stone-900">
                        {formatINR(line.line_total)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5 text-xs text-stone-600">
                  <div className="flex justify-between">
                    <span>Item Subtotal</span>
                    <span className="tabular-price">
                      {formatINR(pricing.subtotal)}
                    </span>
                  </div>
                  {pricing.discount_amount > 0 ? (
                    <div className="flex justify-between text-emerald-700 font-medium">
                      <span>Coupon ({pricing.coupon_code})</span>
                      <span className="tabular-price">
                        -{formatINR(pricing.discount_amount)}
                      </span>
                    </div>
                  ) : null}
                  {pricing.cgst_amount > 0 ? (
                    <div className="flex justify-between">
                      <span>CGST ({pricing.cgst_percent}%)</span>
                      <span className="tabular-price">
                        {formatINR(pricing.cgst_amount)}
                      </span>
                    </div>
                  ) : null}
                  {pricing.sgst_amount > 0 ? (
                    <div className="flex justify-between">
                      <span>SGST ({pricing.sgst_percent}%)</span>
                      <span className="tabular-price">
                        {formatINR(pricing.sgst_amount)}
                      </span>
                    </div>
                  ) : null}
                  {pricing.service_charge_amount > 0 ? (
                    <div className="flex justify-between">
                      <span>Service Charge</span>
                      <span className="tabular-price">
                        {formatINR(pricing.service_charge_amount)}
                      </span>
                    </div>
                  ) : null}
                  {orderType === "delivery" ? (
                    <div className="flex justify-between">
                      <span>Delivery Fee</span>
                      <span className="tabular-price">
                        {pricing.delivery_fee_amount === 0
                          ? "FREE"
                          : formatINR(pricing.delivery_fee_amount)}
                      </span>
                    </div>
                  ) : null}
                </div>

                <div className="flex items-center justify-between border-t border-stone-200 pt-3 text-base font-bold text-stone-900">
                  <span>Grand Total</span>
                  <span className="tabular-price">
                    {formatINR(pricing.grand_total)}
                  </span>
                </div>

                <p className="text-[11px] text-stone-500">
                  Est. prep time: ~{pricing.estimated_prep_minutes} mins • Pay
                  at counter / table via Cash or UPI (Demo mode).
                </p>
              </>
            ) : null}

            {submitError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {submitError}
              </div>
            ) : null}

            <Button
              type="submit"
              size="lg"
              className="w-full"
              loading={submitting}
              disabled={!pricing || pricingLoading}
            >
              <CheckCircle2 className="h-4 w-4" />
              Place Order{pricing ? ` • ${formatINR(pricing.grand_total)}` : ""}
            </Button>
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
