"use client";

import { useMemo, useState } from "react";
import { Minus, Plus, CheckCircle2, Info } from "lucide-react";
import type { MenuItemDTO } from "@/lib/menu/filters";
import {
  multiplyPaise,
  paiseToRupees,
  rupeesToPaise,
} from "@/lib/billing/money";
import { formatINRCompact } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea, Label } from "@/components/ui/input";
import { DietaryBadge, SpiceMeter } from "@/components/shared/culinary-badges";

import { useCart } from "@/components/customer/cart-provider";

export interface CustomisationSelection {
  menuItemId: string;
  variantId: string | null;
  addonIds: string[];
  quantity: number;
  notes: string;
  estimatedTotal: number;
}

export function ItemCustomisationPanel({
  item,
  onConfirm,
}: {
  item: MenuItemDTO;
  onConfirm?: (selection: CustomisationSelection) => void;
}) {
  const { addItem, setDrawerOpen } = useCart();
  const defaultVariant =
    item.variants.find((v) => v.is_default && v.is_available) ??
    item.variants.find((v) => v.is_available) ??
    null;

  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    defaultVariant?.id ?? null
  );
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");
  const [confirmedNote, setConfirmedNote] = useState<string | null>(null);

  const groupedAddons = useMemo(() => {
    const groups = new Map<string, MenuItemDTO["addons"]>();
    for (const addon of item.addons.filter((a) => a.is_available)) {
      const list = groups.get(addon.group_name) ?? [];
      list.push(addon);
      groups.set(addon.group_name, list);
    }
    return Array.from(groups.entries());
  }, [item.addons]);

  const unitPrice = useMemo(() => {
    const basePaise = rupeesToPaise(item.base_price);
    const variant = item.variants.find((v) => v.id === selectedVariantId);
    const variantPaise = variant ? rupeesToPaise(variant.price_delta) : 0;
    const addonsPaise = item.addons
      .filter((a) => selectedAddonIds.includes(a.id))
      .reduce((sum, a) => sum + rupeesToPaise(a.price), 0);
    return paiseToRupees(basePaise + variantPaise + addonsPaise);
  }, [item, selectedVariantId, selectedAddonIds]);

  const totalPrice = useMemo(() => {
    return paiseToRupees(multiplyPaise(rupeesToPaise(unitPrice), quantity));
  }, [unitPrice, quantity]);

  function toggleAddon(addonId: string) {
    setSelectedAddonIds((prev) =>
      prev.includes(addonId)
        ? prev.filter((id) => id !== addonId)
        : [...prev, addonId]
    );
  }

  function handleConfirm() {
    const selectedVariant =
      item.variants.find((v) => v.id === selectedVariantId) ?? null;
    const selectedAddons = item.addons
      .filter((a) => selectedAddonIds.includes(a.id))
      .map((a) => ({ id: a.id, name: a.name, price: a.price }));

    addItem({
      menuItemId: item.id,
      slug: item.slug,
      name: item.name,
      imageUrl: item.image_url,
      dietaryType: item.dietary_type,
      variantId: selectedVariant?.id ?? null,
      variantName: selectedVariant?.name ?? null,
      addons: selectedAddons,
      unitPrice,
      quantity,
      notes: notes.trim(),
    });

    const selection: CustomisationSelection = {
      menuItemId: item.id,
      variantId: selectedVariantId,
      addonIds: selectedAddonIds,
      quantity,
      notes: notes.trim(),
      estimatedTotal: totalPrice,
    };

    if (onConfirm) {
      onConfirm(selection);
    } else {
      setConfirmedNote(
        `Added ${quantity}× ${item.name} (${formatINRCompact(
          totalPrice
        )}) to your order!`
      );
      setDrawerOpen(true);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <DietaryBadge type={item.dietary_type} />
          <SpiceMeter level={item.spice_level} showLabel />
        </div>
        <span className="tabular-price text-lg font-bold text-stone-900">
          {formatINRCompact(unitPrice)}
        </span>
      </div>

      {/* Variants */}
      {item.variants.length > 0 ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <Label>Choose Size / Portion</Label>
            <span className="text-[11px] font-medium text-stone-500">
              Required
            </span>
          </div>
          <div className="grid gap-2">
            {item.variants
              .filter((v) => v.is_available)
              .map((variant) => {
                const active = selectedVariantId === variant.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => setSelectedVariantId(variant.id)}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition-colors cursor-pointer ${
                      active
                        ? "border-[#C2410C] bg-orange-50/70 text-stone-900 font-medium"
                        : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                    }`}
                  >
                    <span>{variant.name}</span>
                    <span className="tabular-price text-xs font-semibold text-stone-700">
                      {variant.price_delta === 0
                        ? "Included"
                        : `+${formatINRCompact(variant.price_delta)}`}
                    </span>
                  </button>
                );
              })}
          </div>
        </div>
      ) : null}

      {/* Add-ons */}
      {groupedAddons.map(([groupName, addons]) => (
        <div key={groupName} className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>{groupName}</Label>
            <span className="text-[11px] font-medium text-stone-500">
              Optional
            </span>
          </div>
          <div className="grid gap-2">
            {addons.map((addon) => {
              const checked = selectedAddonIds.includes(addon.id);
              return (
                <button
                  key={addon.id}
                  type="button"
                  onClick={() => toggleAddon(addon.id)}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition-colors cursor-pointer ${
                    checked
                      ? "border-[#C2410C] bg-orange-50/70 text-stone-900 font-medium"
                      : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <DietaryBadge
                      type={addon.is_veg ? "veg" : "non_veg"}
                      showLabel={false}
                    />
                    {addon.name}
                  </span>
                  <span className="tabular-price text-xs font-semibold text-stone-700">
                    +{formatINRCompact(addon.price)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {/* Kitchen Instructions */}
      <div className="space-y-1.5">
        <Label htmlFor={`notes-${item.id}`}>Kitchen Instructions</Label>
        <Textarea
          id={`notes-${item.id}`}
          placeholder="e.g., Less spicy, no raw onion, extra crispy..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={200}
        />
      </div>

      {/* Quantity + Action */}
      <div className="flex items-center gap-3 pt-1">
        <div className="inline-flex items-center rounded-xl border border-stone-300 bg-white">
          <button
            type="button"
            aria-label="Decrease quantity"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            className="flex h-10 w-10 items-center justify-center text-stone-700 hover:bg-stone-100 rounded-l-xl cursor-pointer"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-8 text-center text-sm font-semibold tabular-price">
            {quantity}
          </span>
          <button
            type="button"
            aria-label="Increase quantity"
            onClick={() => setQuantity((q) => Math.min(20, q + 1))}
            className="flex h-10 w-10 items-center justify-center text-stone-700 hover:bg-stone-100 rounded-r-xl cursor-pointer"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <Button
          type="button"
          className="flex-1"
          disabled={!item.is_available}
          onClick={handleConfirm}
        >
          {item.is_available
            ? `Add to Cart • ${formatINRCompact(totalPrice)}`
            : "Currently Unavailable"}
        </Button>
      </div>

      {confirmedNote ? (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
          <span>{confirmedNote}</span>
        </div>
      ) : (
        <p className="flex items-center gap-1.5 text-[11px] text-stone-500">
          <Info className="h-3.5 w-3.5 shrink-0" />
          Final GST & discounts are computed server-side at checkout.
        </p>
      )}
    </div>
  );
}
