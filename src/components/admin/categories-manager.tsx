"use client";

import { useState } from "react";
import { Plus, Pencil, Trash2, X, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";

export interface AdminCategoryRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  item_count: number;
}

export function CategoriesManager({
  initialCategories,
  canEdit,
}: {
  initialCategories: AdminCategoryRow[];
  canEdit: boolean;
}) {
  const [categories, setCategories] = useState(initialCategories);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminCategoryRow | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sortOrder, setSortOrder] = useState(0);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  function openCreate() {
    setEditing(null);
    setName("");
    setDescription("");
    setSortOrder(categories.length + 1);
    setIsActive(true);
    setModalOpen(true);
  }

  function openEdit(cat: AdminCategoryRow) {
    setEditing(cat);
    setName(cat.name);
    setDescription(cat.description ?? "");
    setSortOrder(cat.sort_order);
    setIsActive(cat.is_active);
    setModalOpen(true);
  }

  async function refresh() {
    const res = await fetch("/api/v1/admin/categories");
    const json = await res.json();
    if (res.ok && Array.isArray(json.data)) {
      setCategories(json.data);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const url = editing
        ? `/api/v1/admin/categories/${editing.id}`
        : "/api/v1/admin/categories";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: description || null,
          sort_order: Number(sortOrder),
          is_active: isActive,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message ?? "Failed to save category");
      }

      await refresh();
      setModalOpen(false);
      setFeedback({
        type: "ok",
        text: editing ? "Category updated." : "Category created.",
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Operation failed.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(cat: AdminCategoryRow) {
    if (!confirm(`Delete category "${cat.name}"?`)) return;
    setFeedback(null);

    const res = await fetch(`/api/v1/admin/categories/${cat.id}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedback({
        type: "err",
        text: json?.error?.message ?? "Could not delete category.",
      });
      return;
    }
    await refresh();
    setFeedback({ type: "ok", text: `Deleted "${cat.name}".` });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-stone-900">
            Menu Categories ({categories.length})
          </h1>
          <p className="text-sm text-stone-500">
            Organize dishes and control storefront tab ordering.
          </p>
        </div>
        {canEdit ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Category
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

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase text-stone-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Order</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Slug</th>
                <th className="px-4 py-3 font-semibold">Dishes</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                {canEdit ? (
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {categories.map((cat) => (
                <tr key={cat.id} className="hover:bg-stone-50/70">
                  <td className="px-4 py-3 font-mono text-xs text-stone-500">
                    #{cat.sort_order}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-stone-900">{cat.name}</p>
                    {cat.description ? (
                      <p className="text-xs text-stone-500 line-clamp-1">
                        {cat.description}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-stone-600">
                    {cat.slug}
                  </td>
                  <td className="px-4 py-3 tabular-price font-medium text-stone-800">
                    {cat.item_count}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={cat.is_active ? "success" : "outline"}>
                      {cat.is_active ? "Active" : "Hidden"}
                    </Badge>
                  </td>
                  {canEdit ? (
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openEdit(cat)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDelete(cat)}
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

      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-stone-900">
                {editing ? "Edit Category" : "New Category"}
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
              <div className="space-y-1.5">
                <Label htmlFor="cat-name">Category Name</Label>
                <Input
                  id="cat-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Monsoon Specials"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cat-desc">Description</Label>
                <Textarea
                  id="cat-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short subtitle shown on the homepage..."
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cat-sort">Sort Order</Label>
                  <Input
                    id="cat-sort"
                    type="number"
                    min={0}
                    value={sortOrder}
                    onChange={(e) => setSortOrder(Number(e.target.value))}
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-sm font-medium text-stone-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="h-4 w-4 accent-[#C2410C]"
                    />
                    Visible on Menu
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={saving}>
                  {editing ? "Save Changes" : "Create Category"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
