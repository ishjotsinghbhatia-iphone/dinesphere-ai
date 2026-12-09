"use client";

import { useState } from "react";
import Link from "next/link";
import { Clock, SlidersHorizontal, Sparkles, X } from "lucide-react";
import type { MenuItemDTO } from "@/lib/menu/filters";
import { formatINRCompact } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DietaryBadge, SpiceMeter } from "@/components/shared/culinary-badges";
import { ItemCustomisationPanel } from "@/components/customer/item-customisation-panel";

export function MenuItemCard({ item }: { item: MenuItemDTO }) {
  const [imgError, setImgError] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const hasCustomisation =
    item.variants.length > 0 || item.addons.length > 0;

  return (
    <>
      <article
        className={`group flex flex-col overflow-hidden rounded-2xl border bg-white shadow-xs transition-all hover:shadow-md ${
          item.is_available ? "border-stone-200/90" : "border-stone-200 opacity-75"
        }`}
      >
        <Link
          href={`/menu/${item.slug}`}
          className="relative aspect-[16/10] w-full overflow-hidden bg-stone-100"
        >
          {item.image_url && !imgError ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={item.image_url}
              alt={item.name}
              loading="lazy"
              onError={() => setImgError(true)}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-orange-50 to-stone-200 text-stone-500 text-xs font-medium">
              {item.name}
            </div>
          )}

          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            {item.is_bestseller ? (
              <Badge className="border-amber-300 bg-amber-50/95 text-amber-900 shadow-xs">
                <Sparkles className="h-3 w-3 text-amber-600" />
                Bestseller
              </Badge>
            ) : null}
            {!item.is_available ? (
              <Badge variant="danger">Sold Out</Badge>
            ) : null}
          </div>

          <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-stone-900/80 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
            <Clock className="h-3 w-3" />
            {item.prep_time_minutes} min
          </span>
        </Link>

        <div className="flex flex-1 flex-col p-4">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <DietaryBadge type={item.dietary_type} />
            <SpiceMeter level={item.spice_level} />
          </div>

          <Link href={`/menu/${item.slug}`} className="group/title">
            <h3 className="font-display text-base font-bold text-stone-900 group-hover/title:text-[#C2410C] transition-colors line-clamp-1">
              {item.name}
            </h3>
          </Link>

          <p className="mt-1 text-xs text-stone-600 line-clamp-2 leading-relaxed">
            {item.description}
          </p>

          {item.allergens.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap gap-1">
              {item.allergens.map((allergen) => (
                <span
                  key={allergen}
                  className="rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium capitalize text-stone-600"
                >
                  Contains {allergen}
                </span>
              ))}
            </div>
          ) : (
            <div className="mt-2.5">
              <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                No major listed allergens
              </span>
            </div>
          )}

          <div className="mt-auto flex items-center justify-between gap-2 pt-4">
            <div>
              <span className="tabular-price text-base font-bold text-stone-900">
                {formatINRCompact(item.base_price)}
              </span>
              {hasCustomisation ? (
                <span className="block text-[10px] font-medium text-stone-500">
                  Customisable
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={item.is_available ? "primary" : "outline"}
                disabled={!item.is_available}
                onClick={() => setModalOpen(true)}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {hasCustomisation ? "Customise" : "Quick View"}
              </Button>
            </div>
          </div>
        </div>
      </article>

      {/* Customisation Modal */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-stone-950/60 p-0 sm:p-4 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-stone-100 pb-4 mb-4">
              <div>
                <h2 className="font-display text-lg font-bold text-stone-900">
                  {item.name}
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  {item.serving_size ?? item.category_name} •{" "}
                  {item.prep_time_minutes} min prep
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setModalOpen(false)}
                className="rounded-xl p-1.5 text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <ItemCustomisationPanel item={item} />

            <div className="mt-4 border-t border-stone-100 pt-3 text-center">
              <Link
                href={`/menu/${item.slug}`}
                className="text-xs font-semibold text-[#C2410C] hover:underline"
              >
                View Full Ingredients, Allergens & Reviews →
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
