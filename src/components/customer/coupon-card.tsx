"use client";

import { useState } from "react";
import { Copy, Check, Tag } from "lucide-react";
import type { PublicOfferDTO } from "@/lib/menu/filters";
import { formatINRCompact } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

export function CouponCard({ offer }: { offer: PublicOfferDTO }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(offer.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }

  const headline =
    offer.discount_type === "percentage"
      ? `${offer.discount_value}% OFF${
          offer.max_discount_amount
            ? ` (up to ${formatINRCompact(offer.max_discount_amount)})`
            : ""
        }`
      : `FLAT ${formatINRCompact(offer.discount_value)} OFF`;

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-dashed border-orange-300 bg-white p-4 shadow-xs transition-shadow hover:shadow-sm">
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <Badge variant="brand">
            <Tag className="h-3 w-3" />
            {headline}
          </Badge>
          {offer.min_order_amount > 0 ? (
            <span className="text-[11px] font-medium text-stone-500">
              Min {formatINRCompact(offer.min_order_amount)}
            </span>
          ) : null}
        </div>
        <h3 className="font-display text-sm font-bold text-stone-900">
          {offer.title}
        </h3>
        {offer.description ? (
          <p className="text-xs text-stone-600 leading-relaxed">
            {offer.description}
          </p>
        ) : null}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-stone-100 pt-3">
        <code className="rounded-lg bg-stone-100 px-2.5 py-1 font-mono text-xs font-bold tracking-wide text-stone-900">
          {offer.code}
        </code>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-orange-50 px-2.5 py-1 text-xs font-semibold text-[#C2410C] hover:bg-orange-100 transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy Code
            </>
          )}
        </button>
      </div>
    </div>
  );
}
