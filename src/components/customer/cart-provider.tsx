"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { multiplyPaise, paiseToRupees, rupeesToPaise } from "@/lib/billing/money";
import type { DietaryType } from "@/types/domain";

export interface CartAddonItem {
  id: string;
  name: string;
  price: number;
}

export interface CartLineItem {
  cartKey: string;
  menuItemId: string;
  slug: string;
  name: string;
  imageUrl: string | null;
  dietaryType: DietaryType;
  variantId: string | null;
  variantName: string | null;
  addons: CartAddonItem[];
  unitPrice: number;
  quantity: number;
  notes: string;
}

export interface ActiveTableSession {
  id: string;
  table_number: string;
  label: string | null;
  zone: string;
}

interface CartContextValue {
  items: CartLineItem[];
  itemCount: number;
  estimatedSubtotal: number;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  activeTable: ActiveTableSession | null;
  addItem: (item: Omit<CartLineItem, "cartKey">) => void;
  updateQuantity: (cartKey: string, delta: number) => void;
  removeItem: (cartKey: string) => void;
  clearCart: () => void;
}

const STORAGE_KEY = "dinesphere_cart_v1";

const CartContext = createContext<CartContextValue | null>(null);

export function buildCartKey(input: {
  menuItemId: string;
  variantId: string | null;
  addons: CartAddonItem[];
  notes: string;
}): string {
  const addonIds = input.addons
    .map((a) => a.id)
    .sort()
    .join(",");
  return `${input.menuItemId}::${input.variantId ?? "base"}::${addonIds}::${input.notes.trim().toLowerCase()}`;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartLineItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTable, setActiveTable] = useState<ActiveTableSession | null>(
    null
  );

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setItems(parsed);
        }
      }
    } catch {
      // Ignore storage read errors
    }
    setHydrated(true);

    // Load active HttpOnly QR table session if present
    fetch("/api/v1/tables/session")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.data?.active && json.data.table) {
          setActiveTable(json.data.table);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items, hydrated]);

  function addItem(input: Omit<CartLineItem, "cartKey">) {
    const cartKey = buildCartKey(input);
    setItems((prev) => {
      const idx = prev.findIndex((x) => x.cartKey === cartKey);
      if (idx >= 0) {
        const next = prev.slice();
        next[idx] = {
          ...next[idx],
          quantity: Math.min(25, next[idx].quantity + input.quantity),
        };
        return next;
      }
      return [...prev, { ...input, cartKey }];
    });
  }

  function updateQuantity(cartKey: string, delta: number) {
    setItems((prev) =>
      prev
        .map((item) =>
          item.cartKey === cartKey
            ? { ...item, quantity: Math.min(25, item.quantity + delta) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  }

  function removeItem(cartKey: string) {
    setItems((prev) => prev.filter((item) => item.cartKey !== cartKey));
  }

  function clearCart() {
    setItems([]);
  }

  const itemCount = useMemo(
    () => items.reduce((sum, i) => sum + i.quantity, 0),
    [items]
  );

  const estimatedSubtotal = useMemo(() => {
    const totalPaise = items.reduce(
      (sum, i) => sum + multiplyPaise(rupeesToPaise(i.unitPrice), i.quantity),
      0
    );
    return paiseToRupees(totalPaise);
  }, [items]);

  return (
    <CartContext.Provider
      value={{
        items,
        itemCount,
        estimatedSubtotal,
        drawerOpen,
        setDrawerOpen,
        activeTable,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}
