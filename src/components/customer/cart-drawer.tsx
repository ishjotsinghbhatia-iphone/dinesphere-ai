"use client";

import Link from "next/link";
import { Minus, Plus, ShoppingBag, Trash2, X, QrCode, ArrowRight } from "lucide-react";
import { useCart } from "@/components/customer/cart-provider";
import { formatINRCompact } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DietaryBadge } from "@/components/shared/culinary-badges";
import { multiplyPaise, paiseToRupees, rupeesToPaise } from "@/lib/billing/money";

export function CartDrawer() {
  const {
    items,
    itemCount,
    estimatedSubtotal,
    drawerOpen,
    setDrawerOpen,
    activeTable,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCart();

  if (!drawerOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-stone-950/60 backdrop-blur-xs"
      onClick={() => setDrawerOpen(false)}
    >
      <div
        className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-[#C2410C]" />
            <h2 className="font-display text-lg font-bold text-stone-900">
              Your Order ({itemCount})
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close cart"
            onClick={() => setDrawerOpen(false)}
            className="rounded-xl p-1.5 text-stone-500 hover:bg-stone-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Active QR Table Strip */}
        {activeTable ? (
          <div className="flex items-center gap-2 border-b border-emerald-200 bg-emerald-50 px-5 py-2.5 text-xs font-medium text-emerald-900">
            <QrCode className="h-4 w-4 text-emerald-700 shrink-0" />
            <span>
              Dine-in session active:{" "}
              <strong>Table {activeTable.table_number}</strong> ({activeTable.zone})
            </span>
          </div>
        ) : null}

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center space-y-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-[#C2410C]">
                <ShoppingBag className="h-7 w-7" />
              </div>
              <p className="font-display text-base font-bold text-stone-900">
                Your cart is empty
              </p>
              <p className="text-xs text-stone-500 max-w-xs">
                Explore Urban Zaika Café&apos;s wraps, burgers, bowls, and cold
                brews to start your order.
              </p>
              <Link href="/menu" onClick={() => setDrawerOpen(false)}>
                <Button size="sm">Browse Digital Menu</Button>
              </Link>
            </div>
          ) : (
            items.map((item) => {
              const lineTotal = paiseToRupees(
                multiplyPaise(rupeesToPaise(item.unitPrice), item.quantity)
              );
              return (
                <div
                  key={item.cartKey}
                  className="rounded-2xl border border-stone-200 p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <DietaryBadge type={item.dietaryType} showLabel={false} />
                        <p className="font-semibold text-sm text-stone-900">
                          {item.name}
                        </p>
                      </div>
                      {item.variantName ? (
                        <p className="text-[11px] text-stone-500">
                          Size: {item.variantName}
                        </p>
                      ) : null}
                      {item.addons.length > 0 ? (
                        <p className="text-[11px] text-stone-500">
                          Add-ons: {item.addons.map((a) => a.name).join(", ")}
                        </p>
                      ) : null}
                      {item.notes ? (
                        <p className="text-[11px] italic text-amber-800">
                          Note: &ldquo;{item.notes}&rdquo;
                        </p>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      aria-label="Remove item"
                      onClick={() => removeItem(item.cartKey)}
                      className="rounded-lg p-1 text-stone-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <div className="inline-flex items-center rounded-lg border border-stone-300 bg-white">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.cartKey, -1)}
                        className="flex h-7 w-7 items-center justify-center text-stone-700 hover:bg-stone-100 rounded-l-lg cursor-pointer"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-7 text-center text-xs font-bold tabular-price">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.cartKey, 1)}
                        className="flex h-7 w-7 items-center justify-center text-stone-700 hover:bg-stone-100 rounded-r-lg cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>

                    <span className="tabular-price text-sm font-bold text-stone-900">
                      {formatINRCompact(lineTotal)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        {items.length > 0 ? (
          <div className="border-t border-stone-200 bg-stone-50 p-5 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-stone-600">Item Subtotal</span>
              <span className="tabular-price text-base font-bold text-stone-900">
                {formatINRCompact(estimatedSubtotal)}
              </span>
            </div>
            <p className="text-[11px] text-stone-500">
              Coupons, loyalty points & applicable GST are calculated on the
              server at checkout.
            </p>
            <div className="flex gap-2">
              <Link
                href="/cart"
                onClick={() => setDrawerOpen(false)}
                className="flex-1"
              >
                <Button variant="outline" className="w-full">
                  View Cart
                </Button>
              </Link>
              <Link
                href="/checkout"
                onClick={() => setDrawerOpen(false)}
                className="flex-1"
              >
                <Button className="w-full">
                  Checkout
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
            <button
              type="button"
              onClick={clearCart}
              className="w-full text-center text-[11px] font-medium text-stone-400 hover:text-red-600 cursor-pointer"
            >
              Clear cart
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
