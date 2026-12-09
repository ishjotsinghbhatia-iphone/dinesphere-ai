import Link from "next/link";
import {
  ArrowRight,
  Clock,
  MapPin,
  Search,
  Sparkles,
  Star,
  Store,
  ShoppingBag,
  Bike,
  Tag,
} from "lucide-react";
import { getActiveTenant } from "@/lib/tenant/resolver";
import {
  fetchCategoriesFromDb,
  fetchFeaturedReviewsFromDb,
  fetchMenuItemsFromDb,
  fetchPublicOffersFromDb,
} from "@/lib/menu/repository";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import { MenuItemCard } from "@/components/customer/menu-item-card";
import { CouponCard } from "@/components/customer/coupon-card";

export default async function HomePage() {
  const [tenant, catRes, menuRes, offersRes, reviewsRes] = await Promise.all([
    getActiveTenant(),
    fetchCategoriesFromDb(),
    fetchMenuItemsFromDb({ sort: "popular" }),
    fetchPublicOffersFromDb(),
    fetchFeaturedReviewsFromDb(3),
  ]);

  const featuredItems = menuRes.items
    .filter((i) => i.is_featured || i.is_bestseller)
    .slice(0, 6);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10 space-y-12">
      {/* Editorial Hero Section */}
      <section className="relative overflow-hidden rounded-3xl bg-[#1C1917] px-6 py-10 text-white shadow-md sm:px-12 lg:py-14">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="border-orange-500/40 bg-orange-500/20 text-orange-200">
                <Sparkles className="h-3.5 w-3.5" />
                {tenant.restaurant.tagline}
              </Badge>
              {reviewsRes.totalCount > 0 ? (
                <Badge className="border-amber-400/30 bg-amber-500/15 text-amber-200">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {reviewsRes.averageRating} ({reviewsRes.totalCount} reviews)
                </Badge>
              ) : null}
            </div>

            <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-5xl leading-[1.1]">
              Fresh Indian Café Flavours, Crafted to Order.
            </h1>

            <p className="text-sm sm:text-base text-stone-300 leading-relaxed max-w-xl">
              {tenant.restaurant.description}
            </p>

            {/* Quick Menu Search Bar */}
            <form
              action="/menu"
              method="GET"
              className="flex flex-col sm:flex-row gap-2.5 max-w-xl pt-1"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="search"
                  name="q"
                  placeholder="Craving Peri Peri Paneer Wrap, Cold Coffee, Chai..."
                  className="h-12 w-full rounded-xl border border-stone-700 bg-stone-900/90 pl-10 pr-4 text-sm text-white placeholder:text-stone-400 focus:border-orange-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-6 text-sm font-semibold text-white hover:bg-[#C2410C] transition-colors cursor-pointer"
              >
                Explore Menu
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            {/* Order Modes & Location Strip */}
            <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-stone-300">
              {tenant.settings.dine_in_enabled ? (
                <span className="inline-flex items-center gap-1.5">
                  <Store className="h-4 w-4 text-orange-400" />
                  Dine-in QR Ordering
                </span>
              ) : null}
              {tenant.settings.takeaway_enabled ? (
                <span className="inline-flex items-center gap-1.5">
                  <ShoppingBag className="h-4 w-4 text-orange-400" />
                  Express Takeaway
                </span>
              ) : null}
              {tenant.settings.delivery_enabled ? (
                <span className="inline-flex items-center gap-1.5">
                  <Bike className="h-4 w-4 text-orange-400" />
                  Local Delivery
                </span>
              ) : null}
            </div>
          </div>

          <div className="lg:col-span-5 hidden lg:block">
            <div className="rounded-2xl border border-stone-800 bg-stone-900/90 p-5 space-y-4">
              <div className="flex items-center justify-between text-xs text-stone-400">
                <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  Open Today • 9:00 AM – 11:00 PM
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  10–18 min prep
                </span>
              </div>
              <div className="space-y-2 border-t border-stone-800 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-orange-400">
                  Order Without Registration
                </p>
                <p className="text-sm text-stone-200 leading-relaxed">
                  Browse the full menu, filter by veg/vegan, spice level, or
                  allergens, and customise every dish as a guest — or sign in to
                  collect loyalty points.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-stone-400 border-t border-stone-800 pt-3">
                <MapPin className="h-4 w-4 text-orange-400 shrink-0" />
                <span>
                  {tenant.restaurant.address_line1},{" "}
                  {tenant.restaurant.address_line2}, {tenant.restaurant.city}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Database Connection Gate */}
      {!tenant.connected ? (
        <DatabaseSetupNotice section="Live Menu, Categories & Offers" />
      ) : (
        <>
          {/* 8 Food Categories Showcase */}
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl font-bold text-stone-900">
                  Explore by Category
                </h2>
                <p className="text-sm text-stone-600">
                  {catRes.categories.length} handcrafted café menus —{" "}
                  {menuRes.items.length} dishes live from PostgreSQL
                </p>
              </div>
              <Link
                href="/menu"
                className="text-sm font-semibold text-[#C2410C] hover:underline"
              >
                Full Menu →
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {catRes.categories.map((cat) => (
                <Link
                  key={cat.id}
                  href={`/menu?category=${cat.slug}`}
                  className="group relative overflow-hidden rounded-2xl border border-stone-200 bg-white p-4 shadow-xs transition-all hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-md"
                >
                  <div className="flex flex-col justify-between h-full space-y-2">
                    <h3 className="font-display text-sm sm:text-base font-bold text-stone-900 group-hover:text-[#C2410C] transition-colors">
                      {cat.name}
                    </h3>
                    {cat.description ? (
                      <p className="text-xs text-stone-500 line-clamp-2">
                        {cat.description}
                      </p>
                    ) : null}
                    <span className="text-xs font-semibold text-[#C2410C]">
                      {cat.item_count} dishes →
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          {/* Bestsellers & Chef's Picks */}
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl font-bold text-stone-900">
                  Guest Favourites & Signatures
                </h2>
                <p className="text-sm text-stone-600">
                  Most ordered dishes at {tenant.restaurant.name}
                </p>
              </div>
              <Link
                href="/menu"
                className="text-sm font-semibold text-[#C2410C] hover:underline"
              >
                View All {menuRes.items.length} →
              </Link>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {featuredItems.map((item) => (
                <MenuItemCard key={item.id} item={item} />
              ))}
            </div>
          </section>

          {/* Offers & Coupons Strip */}
          {offersRes.offers.length > 0 ? (
            <section className="space-y-4">
              <div className="flex items-end justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Tag className="h-5 w-5 text-[#C2410C]" />
                  <div>
                    <h2 className="font-display text-2xl font-bold text-stone-900">
                      Active Offers & Coupons
                    </h2>
                    <p className="text-sm text-stone-600">
                      Copy a code and apply at checkout for instant savings
                    </p>
                  </div>
                </div>
                <Link
                  href="/offers"
                  className="text-sm font-semibold text-[#C2410C] hover:underline"
                >
                  All Offers ({offersRes.offers.length}) →
                </Link>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {offersRes.offers.slice(0, 3).map((offer) => (
                  <CouponCard key={offer.id} offer={offer} />
                ))}
              </div>
            </section>
          ) : null}

          {/* Guest Reviews */}
          {reviewsRes.reviews.length > 0 ? (
            <section className="space-y-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-stone-900">
                  Loved by Bengaluru Foodies
                </h2>
                <p className="text-sm text-stone-600">
                  Rated {reviewsRes.averageRating}/5 across{" "}
                  {reviewsRes.totalCount} verified orders
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                {reviewsRes.reviews.map((rev) => (
                  <Card key={rev.id}>
                    <CardContent className="p-5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-stone-900">
                          {rev.reviewer_name}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-800">
                          <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                          {rev.rating}.0
                        </span>
                      </div>
                      <p className="text-xs text-stone-600 leading-relaxed">
                        &ldquo;{rev.comment}&rdquo;
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
