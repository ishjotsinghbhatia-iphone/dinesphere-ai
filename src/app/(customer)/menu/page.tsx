import {
  fetchCategoriesFromDb,
  fetchMenuItemsFromDb,
} from "@/lib/menu/repository";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import { MenuExplorer } from "@/components/customer/menu-explorer";

export default async function DigitalMenuPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  const params = await searchParams;
  const [tenant, catRes, menuRes] = await Promise.all([
    getActiveTenant(),
    fetchCategoriesFromDb(),
    fetchMenuItemsFromDb({ sort: "popular" }),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-stone-900">
          {tenant.restaurant.name} — Digital Menu
        </h1>
        <p className="text-sm text-stone-600">
          Filter by dietary preference, spice level, budget, or allergens. All
          prices in INR (₹) exclusive of applicable GST.
        </p>
      </div>

      {!tenant.connected ? (
        <DatabaseSetupNotice section="Digital Menu" />
      ) : (
        <MenuExplorer
          categories={catRes.categories}
          initialItems={menuRes.items}
          initialCategory={params.category ?? "all"}
          initialQuery={params.q ?? ""}
        />
      )}
    </div>
  );
}
