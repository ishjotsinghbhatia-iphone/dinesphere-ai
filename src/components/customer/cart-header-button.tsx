"use client";

import { ShoppingBag, QrCode } from "lucide-react";
import { useCart } from "@/components/customer/cart-provider";
import { formatINRCompact } from "@/lib/utils";

export function CartHeaderButton() {
  const { itemCount, estimatedSubtotal, setDrawerOpen, activeTable } = useCart();

  return (
    <div className="flex items-center gap-2">
      {activeTable ? (
        <span className="hidden lg:inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
          <QrCode className="h-3.5 w-3.5" />
          Table {activeTable.table_number}
        </span>
      ) : null}

      <button
        type="button"
        onClick={() => setDrawerOpen(true)}
        className="relative inline-flex items-center gap-1.5 rounded-xl bg-[#1C1917] px-3 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#292524] transition-colors cursor-pointer"
      >
        <ShoppingBag className="h-4 w-4 text-orange-400" />
        <span className="hidden sm:inline tabular-price">
          {itemCount > 0 ? formatINRCompact(estimatedSubtotal) : "Cart"}
        </span>
        {itemCount > 0 ? (
          <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#EA580C] px-1.5 text-[11px] font-bold text-white tabular-price">
            {itemCount}
          </span>
        ) : null}
      </button>
    </div>
  );
}
