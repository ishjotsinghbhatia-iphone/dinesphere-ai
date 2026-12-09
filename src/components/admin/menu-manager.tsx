"use client";

import { useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Search, X, CheckCircle2 } from "lucide-react";
import type { MenuCategoryDTO, MenuItemDTO } from "@/lib/menu/filters";
import type { DietaryType, SpiceLevel } from "@/types/domain";
import { formatINRCompact } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { DietaryBadge, SpiceMeter } from "@/components/shared/culinary-badges";

export function MenuManager({
  initialItems,
  categories,
  canWrite,
  canToggleAvailability,
}: {
  initialItems: MenuItemDTO[];
  categories: MenuCategoryDTO[];
  canWrite: boolean;
  canToggleAvailability: boolean;
}) {
  const [items, setItems] = useState(initialItems);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MenuItemDTO | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [description, setDescription] = useState("");
  const [basePrice, setBasePrice] = useState("199");
  const [dietaryType, setDietaryType] = useState<DietaryType>("veg");
  const [spiceLevel, setSpiceLevel] = useState<SpiceLevel>("mild");
  const [prepTime, setPrepTime] = useState("15");
  const [servingSize, setServingSize] = useState("Serves 1");
  const [ingredientsText, setIngredientsText] = useState("");
  const [allergensText, setAllergensText] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [isAvailable, setIsAvailable] = useState(true);
  const [isBestseller, setIsBestseller] = useState(false);
  const [isFeatured, setIsFeatured] = useState(false);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (categoryFilter !== "all" && item.category_slug !== categoryFilter) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.category_name.toLowerCase().includes(q) ||
          item.ingredients.some((i) => i.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [items, search, categoryFilter]);

  async function refresh() {
    const res = await fetch("/api/v1/admin/menu");
    const json = await res.json();
    if (res.ok && Array.isArray(json.data)) {
      setItems(json.data);
    }
  }

  function openCreate() {
    setEditing(null);
    setName("");
    setCategoryId(categories[0]?.id ?? "");
    setDescription("");
    setBasePrice("199");
    setDietaryType("veg");
    setSpiceLevel("mild");
    setPrepTime("15");
    setServingSize("Serves 1");
    setIngredientsText("");
    setAllergensText("");
    setImageUrl("");
    setIsAvailable(true);
    setIsBestseller(false);
    setIsFeatured(false);
    setModalOpen(true);
  }

  function openEdit(item: MenuItemDTO) {
    setEditing(item);
    setName(item.name);
    setCategoryId(item.category_id);
    setDescription(item.description);
    setBasePrice(String(item.base_price));
    setDietaryType(item.dietary_type);
    setSpiceLevel(item.spice_level);
    setPrepTime(String(item.prep_time_minutes));
    setServingSize(item.serving_size ?? "");
    setIngredientsText(item.ingredients.join(", "));
    setAllergensText(item.allergens.join(", "));
    setImageUrl(item.image_url ?? "");
    setIsAvailable(item.is_available);
    setIsBestseller(item.is_bestseller);
    setIsFeatured(item.is_featured);
    setModalOpen(true);
  }

  async function handleToggleAvailability(item: MenuItemDTO) {
    setTogglingId(item.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/menu/${item.id}/availability`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_available: !item.is_available }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message ?? "Failed to update availability");
      }
      setItems((prev) =>
        prev.map((m) =>
          m.id === item.id ? { ...m, is_available: !item.is_available } : m
        )
      );
      setFeedback({
        type: "ok",
        text: `${item.name} marked ${!item.is_available ? "Available" : "Sold Out"}.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Toggle failed.",
      });
    } finally {
      setTogglingId(null);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const payload = {
        category_id: categoryId,
        name,
        description,
        base_price: Number(basePrice),
        dietary_type: dietaryType,
        spice_level: spiceLevel,
        prep_time_minutes: Number(prepTime),
        serving_size: servingSize || null,
        image_url: imageUrl || null,
        ingredients: ingredientsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        allergens: allergensText
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
        is_available: isAvailable,
        is_bestseller: isBestseller,
        is_featured: isFeatured,
      };

      const url = editing
        ? `/api/v1/admin/menu/${editing.id}`
        : "/api/v1/admin/menu";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message ?? "Failed to save dish");
      }

      await refresh();
      setModalOpen(false);
      setFeedback({
        type: "ok",
        text: editing ? `Updated "${name}".` : `Created "${name}".`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Save failed.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: MenuItemDTO) {
    if (!confirm(`Permanently delete "${item.name}" from the menu?`)) return;
    const res = await fetch(`/api/v1/admin/menu/${item.id}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedback({
        type: "err",
        text: json?.error?.message ?? "Delete failed.",
      });
      return;
    }
    await refresh();
    setFeedback({ type: "ok", text: `Deleted "${item.name}".` });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-stone-900">
            Menu & Item Availability ({items.length})
          </h1>
          <p className="text-sm text-stone-500">
            Manage dishes, INR pricing, verified allergens, and live 86 toggles.
          </p>
        </div>
        {canWrite ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Dish
          </Button>
        ) : null}
      </div>

      {feedback ? (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      ) : null}

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <Input
            type="search"
            placeholder="Search menu items or ingredients..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-10 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-800"
        >
          <option value="all">All Categories ({items.length})</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase text-stone-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Dish</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Price</th>
                <th className="px-4 py-3 font-semibold">Diet & Spice</th>
                <th className="px-4 py-3 font-semibold">Availability</th>
                {canWrite ? (
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-stone-50/70">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-stone-900">
                        {item.name}
                      </span>
                      {item.is_bestseller ? (
                        <Badge variant="warning">Bestseller</Badge>
                      ) : null}
                    </div>
                    <p className="text-xs text-stone-500 line-clamp-1 max-w-md">
                      {item.description}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs text-stone-600">
                    {item.category_name}
                  </td>
                  <td className="px-4 py-3 font-semibold tabular-price text-stone-900">
                    {formatINRCompact(item.base_price)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <DietaryBadge type={item.dietary_type} showLabel={false} />
                      <SpiceMeter level={item.spice_level} />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={!canToggleAvailability || togglingId === item.id}
                      onClick={() => handleToggleAvailability(item)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                        canToggleAvailability ? "cursor-pointer" : "cursor-default"
                      } ${
                        item.is_available
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                          : "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          item.is_available ? "bg-emerald-500" : "bg-red-500"
                        }`}
                      />
                      {togglingId === item.id
                        ? "..."
                        : item.is_available
                        ? "In Stock"
                        : "Sold Out"}
                    </button>
                  </td>
                  {canWrite ? (
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openEdit(item)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDelete(item)}
                          className="text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Add / Edit Dish Modal */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h2 className="font-display text-lg font-bold text-stone-900">
                {editing ? `Edit: ${editing.name}` : "Add New Menu Dish"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="dish-name">Dish Name</Label>
                  <Input
                    id="dish-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Tandoori Paneer Tikka"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dish-cat">Category</Label>
                  <select
                    id="dish-cat"
                    required
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="dish-desc">Description</Label>
                <Textarea
                  id="dish-desc"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor="dish-price">Price (INR ₹)</Label>
                  <Input
                    id="dish-price"
                    type="number"
                    step="0.5"
                    min="0"
                    required
                    value={basePrice}
                    onChange={(e) => setBasePrice(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dish-diet">Dietary</Label>
                  <select
                    id="dish-diet"
                    value={dietaryType}
                    onChange={(e) => setDietaryType(e.target.value as DietaryType)}
                    className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                  >
                    <option value="veg">Veg</option>
                    <option value="vegan">Vegan</option>
                    <option value="egg">Egg</option>
                    <option value="non_veg">Non-Veg</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dish-spice">Spice</Label>
                  <select
                    id="dish-spice"
                    value={spiceLevel}
                    onChange={(e) => setSpiceLevel(e.target.value as SpiceLevel)}
                    className="h-10 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                  >
                    <option value="none">None</option>
                    <option value="mild">Mild</option>
                    <option value="medium">Medium</option>
                    <option value="spicy">Spicy</option>
                    <option value="extra_spicy">Extra Spicy</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dish-prep">Prep (mins)</Label>
                  <Input
                    id="dish-prep"
                    type="number"
                    min="1"
                    required
                    value={prepTime}
                    onChange={(e) => setPrepTime(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="dish-ing">Ingredients (comma-separated)</Label>
                  <Input
                    id="dish-ing"
                    value={ingredientsText}
                    onChange={(e) => setIngredientsText(e.target.value)}
                    placeholder="Paneer, Tortilla, Peri Peri Spice"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dish-allergens">Verified Allergens (comma-separated)</Label>
                  <Input
                    id="dish-allergens"
                    value={allergensText}
                    onChange={(e) => setAllergensText(e.target.value)}
                    placeholder="dairy, gluten, nuts"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="dish-serving">Serving Size</Label>
                  <Input
                    id="dish-serving"
                    value={servingSize}
                    onChange={(e) => setServingSize(e.target.value)}
                    placeholder="Serves 1"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dish-img">Image URL (optional)</Label>
                  <Input
                    id="dish-img"
                    type="url"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://images.unsplash.com/..."
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-1 text-sm text-stone-700">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAvailable}
                    onChange={(e) => setIsAvailable(e.target.checked)}
                    className="h-4 w-4 accent-[#C2410C]"
                  />
                  In Stock
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isBestseller}
                    onChange={(e) => setIsBestseller(e.target.checked)}
                    className="h-4 w-4 accent-[#C2410C]"
                  />
                  Bestseller
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                    className="h-4 w-4 accent-[#C2410C]"
                  />
                  Featured on Homepage
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-stone-100 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={saving}>
                  {editing ? "Save Changes" : "Create Dish"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
