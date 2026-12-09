"use client";

import Link from "next/link";
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { useCart } from "@/components/customer/cart-provider";
import { multiplyPaise, paiseToRupees, rupeesToPaise } from "@/lib/billing/money";
import { formatINRCompact } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DietaryBadge } from "@/components/shared/culinary-badges";

export default function CartPage() {
  const { items, itemCount, estimatedSubtotal, updateQuantity, removeItem, clearCart } =
    useCart();

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-stone-900">
            Shopping Cart ({itemCount})
          </h1>
          <p className="text-sm text-stone-600">
            Review your customisations before proceeding to checkout.
          </p>
        </div>
        {items.length > 0 ? (
          <Button variant="ghost" size="sm" onClick={clearCart}>
            Clear Cart
          </Button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <Card>
          <CardContent className="py-14 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-[#C2410C]">
              <ShoppingBag className="h-7 w-7" />
            </div>
            <h2 className="font-display text-lg font-bold text-stone-900">
              Your cart is currently empty
            </h2>
            <p className="text-sm text-stone-500 max-w-sm mx-auto">
              Add freshly prepared Indian café dishes, wraps, or cold brews from
              our digital menu.
            </p>
            <Link href="/menu">
              <Button>Explore Digital Menu</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-3">
            {items.map((item) => {
              const lineTotal = paiseToRupees(
                multiplyPaise(rupeesToPaise(item.unitPrice), item.quantity)
              );
              return (
                <Card key={item.cartKey}>
                  <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <DietaryBadge type={item.dietaryType} showLabel={false} />
                        <Link
                          href={`/menu/${item.slug}`}
                          className="font-display font-bold text-stone-900 hover:text-[#C2410C]"
                        >
                          {item.name}
                        </Link>
                      </div>
                      {item.variantName ? (
                        <p className="text-xs text-stone-500">
                          Size: {item.variantName}
                        </p>
                      ) : null}
                      {item.addons.length > 0 ? (
                        <p className="text-xs text-stone-500">
                          Add-ons: {item.addons.map((a) => a.name).join(", ")}
                        </p>
                      ) : null}
                      {item.notes ? (
                        <p className="text-xs italic text-amber-800">
                          Note: &ldquo;{item.notes}&rdquo;
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4">
                      <div className="inline-flex items-center rounded-xl border border-stone-300 bg-white">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.cartKey, -1)}
                          className="flex h-8 w-8 items-center justify-center text-stone-700 hover:bg-stone-100 rounded-l-xl cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-8 text-center text-xs font-bold tabular-price">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.cartKey, 1)}
                          className="flex h-8 w-8 items-center justify-center text-stone-700 hover:bg-stone-100 rounded-r-xl cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <span className="tabular-price font-bold text-stone-900 min-w-[70px] text-right">
                        {formatINRCompact(lineTotal)}
                      </span>

                      <button
                        type="button"
                        onClick={() => removeItem(item.cartKey)}
                        aria-label="Remove item"
                        className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <div className="lg:col-span-4">
            <Card className="sticky top-24">
              <CardHeader>
                <CardTitle>Order Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-stone-600">Estimated Subtotal</span>
                  <span className="tabular-price font-bold text-stone-900">
                    {formatINRCompact(estimatedSubtotal)}
                  </span>
                </div>
                <p className="text-xs text-stone-500">
                  Applicable GST (5%), coupons, and delivery fees are computed
                  authoritatively on the server during checkout.
                </p>
                <Link href="/checkout" className="block">
                  <Button className="w-full" size="lg">
                    Proceed to Checkout
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
