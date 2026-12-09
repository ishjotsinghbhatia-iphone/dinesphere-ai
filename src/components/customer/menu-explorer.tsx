"use client";

import { useMemo, useState } from "react";
import { Search, SlidersHorizontal, RotateCcw } from "lucide-react";
import type { MenuCategoryDTO, MenuItemDTO } from "@/lib/menu/filters";
import { filterAndSortMenuItems } from "@/lib/menu/filters";
import type { DietaryType, SpiceLevel } from "@/types/domain";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { MenuItemCard } from "@/components/customer/menu-item-card";

const DIETARY_OPTIONS: { value: DietaryType | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "veg", label: "Veg" },
  { value: "vegan", label: "Vegan" },
  { value: "egg", label: "Egg" },
  { value: "non_veg", label: "Non-Veg" },
];

const SPICE_OPTIONS: { value: SpiceLevel | "all"; label: string }[] = [
  { value: "all", label: "Any Spice" },
  { value: "mild", label: "Mild" },
  { value: "medium", label: "Medium" },
  { value: "spicy", label: "Spicy" },
  { value: "extra_spicy", label: "Extra Spicy" },
];

const BUDGET_OPTIONS = [
  { value: 0, label: "Any Price" },
  { value: 150, label: "Under ₹150" },
  { value: 250, label: "Under ₹250" },
  { value: 350, label: "Under ₹350" },
];

const ALLERGEN_EXCLUSIONS = ["dairy", "gluten", "nuts", "soy", "egg"];

export function MenuExplorer({
  categories,
  initialItems,
  initialCategory = "all",
  initialQuery = "",
}: {
  categories: MenuCategoryDTO[];
  initialItems: MenuItemDTO[];
  initialCategory?: string;
  initialQuery?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);
  const [dietary, setDietary] = useState<DietaryType | "all">("all");
  const [spice, setSpice] = useState<SpiceLevel | "all">("all");
  const [maxPrice, setMaxPrice] = useState<number>(0);
  const [excludeAllergens, setExcludeAllergens] = useState<string[]>([]);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sort, setSort] = useState<
    "popular" | "price_asc" | "price_desc" | "prep_time"
  >("popular");
  const [showFilters, setShowFilters] = useState(false);

  const availableDietaryOptions = useMemo(() => {
    const present = new Set(initialItems.map((item) => item.dietary_type));
    return DIETARY_OPTIONS.filter(
      (opt) => opt.value === "all" || present.has(opt.value)
    );
  }, [initialItems]);

  const filteredItems = useMemo(() => {
    return filterAndSortMenuItems(initialItems, {
      q: query.trim() || undefined,
      category: category === "all" ? undefined : category,
      dietary: dietary === "all" ? undefined : dietary,
      spice: spice === "all" ? undefined : spice,
      maxPrice: maxPrice > 0 ? maxPrice : undefined,
      excludeAllergens:
        excludeAllergens.length > 0 ? excludeAllergens : undefined,
      availableOnly,
      sort,
    });
  }, [
    initialItems,
    query,
    category,
    dietary,
    spice,
    maxPrice,
    excludeAllergens,
    availableOnly,
    sort,
  ]);

  const activeFilterCount =
    (dietary !== "all" ? 1 : 0) +
    (spice !== "all" ? 1 : 0) +
    (maxPrice > 0 ? 1 : 0) +
    excludeAllergens.length +
    (availableOnly ? 1 : 0);

  function resetFilters() {
    setQuery("");
    setCategory("all");
    setDietary("all");
    setSpice("all");
    setMaxPrice(0);
    setExcludeAllergens([]);
    setAvailableOnly(false);
    setSort("popular");
  }

  function toggleAllergen(allergen: string) {
    setExcludeAllergens((prev) =>
      prev.includes(allergen)
        ? prev.filter((a) => a !== allergen)
        : [...prev, allergen]
    );
  }

  return (
    <div className="space-y-6">
      {/* Search + Sort + Filter Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <Input
            type="search"
            placeholder="Search dishes, ingredients (e.g., paneer, cold coffee, spicy)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Sort menu items"
            value={sort}
            onChange={(e) =>
              setSort(
                e.target.value as
                  | "popular"
                  | "price_asc"
                  | "price_desc"
                  | "prep_time"
              )
            }
            className="h-10 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-800 focus:border-[#C2410C] focus:outline-none"
          >
            <option value="popular">Most Popular</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="prep_time">Fastest Prep</option>
          </select>

          <Button
            type="button"
            variant={showFilters || activeFilterCount > 0 ? "secondary" : "outline"}
            onClick={() => setShowFilters((s) => !s)}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
          </Button>
        </div>
      </div>

      {/* Horizontal Category Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setCategory("all")}
          className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            category === "all"
              ? "bg-[#1C1917] text-white"
              : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
          }`}
        >
          All Dishes ({initialItems.length})
        </button>

        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.slug)}
            className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              category === cat.slug
                ? "bg-[#C2410C] text-white"
                : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
            }`}
          >
            {cat.name} ({cat.item_count})
          </button>
        ))}
      </div>

      {/* Expandable Filter Panel */}
      {showFilters ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="grid gap-4 sm:grid-cols-3">
            {/* Dietary */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Dietary Preference
              </p>
              <div className="flex flex-wrap gap-1.5">
                {availableDietaryOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDietary(opt.value)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                      dietary === opt.value
                        ? "bg-[#C2410C] text-white"
                        : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Spice */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Spice Level
              </p>
              <div className="flex flex-wrap gap-1.5">
                {SPICE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSpice(opt.value)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                      spice === opt.value
                        ? "bg-[#C2410C] text-white"
                        : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Budget */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Budget
              </p>
              <div className="flex flex-wrap gap-1.5">
                {BUDGET_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setMaxPrice(opt.value)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                      maxPrice === opt.value
                        ? "bg-[#C2410C] text-white"
                        : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-stone-500">
                Exclude Allergens:
              </span>
              {ALLERGEN_EXCLUSIONS.map((allergen) => {
                const active = excludeAllergens.includes(allergen);
                return (
                  <button
                    key={allergen}
                    type="button"
                    onClick={() => toggleAllergen(allergen)}
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize cursor-pointer transition-colors ${
                      active
                        ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                        : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                    }`}
                  >
                    No {allergen}
                  </button>
                );
              })}

              <label className="ml-2 inline-flex items-center gap-1.5 text-xs font-medium text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={availableOnly}
                  onChange={(e) => setAvailableOnly(e.target.checked)}
                  className="rounded border-stone-300 accent-[#C2410C]"
                />
                In-stock only
              </label>
            </div>

            <Button type="button" size="sm" variant="ghost" onClick={resetFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset All
            </Button>
          </div>
        </div>
      ) : null}

      {/* Result Count */}
      <div className="flex items-center justify-between text-xs text-stone-500">
        <span>
          Showing <strong className="text-stone-900">{filteredItems.length}</strong>{" "}
          of {initialItems.length} dishes
        </span>
        {activeFilterCount > 0 || query || category !== "all" ? (
          <button
            type="button"
            onClick={resetFilters}
            className="font-semibold text-[#C2410C] hover:underline cursor-pointer"
          >
            Clear filters
          </button>
        ) : null}
      </div>

      {/* Menu Grid */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center space-y-3">
          <p className="font-display text-base font-bold text-stone-900">
            No dishes match your current filters
          </p>
          <p className="text-sm text-stone-500">
            Try clearing a dietary, spice, or budget filter to explore all 50
            Urban Zaika Café dishes.
          </p>
          <Button type="button" variant="outline" onClick={resetFilters}>
            Reset Filters
          </Button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => (
            <MenuItemCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
