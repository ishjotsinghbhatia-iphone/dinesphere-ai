import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  Flame,
  ShieldAlert,
  ShieldCheck,
  Star,
  Utensils,
} from "lucide-react";
import { fetchMenuItemBySlug } from "@/lib/menu/repository";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import { ItemCustomisationPanel } from "@/components/customer/item-customisation-panel";
import { MenuItemCard } from "@/components/customer/menu-item-card";

export default async function MenuItemDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { connected, item, reviews, related } = await fetchMenuItemBySlug(slug);

  if (!connected) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <DatabaseSetupNotice section="Dish Details" />
      </div>
    );
  }

  if (!item) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-10">
      <Link
        href="/menu"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Digital Menu
      </Link>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left: Photo, Description, Ingredients & Allergens */}
        <div className="lg:col-span-7 space-y-6">
          <div className="overflow-hidden rounded-3xl border border-stone-200 bg-stone-100 aspect-[16/10]">
            {item.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={item.image_url}
                alt={item.name}
                className="h-full w-full object-cover"
              />
            ) : null}
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="brand">{item.category_name}</Badge>
              {item.is_bestseller ? (
                <Badge variant="warning">Bestseller</Badge>
              ) : null}
              {!item.is_available ? (
                <Badge variant="danger">Currently Sold Out</Badge>
              ) : null}
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-stone-900">
              {item.name}
            </h1>

            <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
              {item.description}
            </p>

            <div className="flex flex-wrap gap-4 pt-1 text-xs font-medium text-stone-600">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-[#C2410C]" />
                Prep: {item.prep_time_minutes} mins
              </span>
              {item.serving_size ? (
                <span className="inline-flex items-center gap-1.5">
                  <Utensils className="h-4 w-4 text-[#C2410C]" />
                  {item.serving_size}
                </span>
              ) : null}
              {item.calories ? (
                <span className="inline-flex items-center gap-1.5">
                  <Flame className="h-4 w-4 text-[#C2410C]" />
                  ~{item.calories} kcal
                </span>
              ) : null}
            </div>
          </div>

          {/* Ingredients */}
          <Card>
            <CardHeader>
              <CardTitle>Ingredients</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {item.ingredients.map((ing) => (
                <span
                  key={ing}
                  className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700"
                >
                  {ing}
                </span>
              ))}
            </CardContent>
          </Card>

          {/* Verified Allergen Information */}
          <Card className="border-amber-200/80 bg-amber-50/40">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-stone-900">
                  {item.allergens.length > 0 ? (
                    <ShieldAlert className="h-4 w-4 text-amber-700" />
                  ) : (
                    <ShieldCheck className="h-4 w-4 text-emerald-700" />
                  )}
                  Allergen Information
                </CardTitle>
                {item.allergen_verified ? (
                  <Badge variant="success">Menu Verified</Badge>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-stone-700">
              {item.allergens.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {item.allergens.map((a) => (
                    <Badge key={a} variant="warning" className="capitalize">
                      Contains {a}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="font-medium text-emerald-800">
                  No major listed allergens (dairy, gluten, nuts, soy, egg,
                  sesame) in standard recipe.
                </p>
              )}
              <p className="text-[11px] text-stone-500">
                Kitchen Notice: Dishes are prepared in a shared café kitchen
                that handles dairy, gluten, soy, sesame, and tree nuts. Please
                notify staff about severe allergies.
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Right: Sticky Customisation Card */}
        <div className="lg:col-span-5">
          <Card className="sticky top-24">
            <CardHeader className="border-b border-stone-100">
              <CardTitle>Customise Your Dish</CardTitle>
            </CardHeader>
            <CardContent className="pt-5">
              <ItemCustomisationPanel item={item} />
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Item Reviews */}
      {reviews.length > 0 ? (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-stone-900">
            Guest Reviews ({reviews.length})
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {reviews.map((rev) => (
              <Card key={rev.id}>
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-stone-900">
                      {rev.reviewer_name}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700">
                      <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                      {rev.rating}.0
                    </span>
                  </div>
                  <p className="text-xs text-stone-600">{rev.comment}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      ) : null}

      {/* Complementary Pairings */}
      {related.length > 0 ? (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-stone-900">
            Pairs Well With
          </h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((rel) => (
              <MenuItemCard key={rel.id} item={rel} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
