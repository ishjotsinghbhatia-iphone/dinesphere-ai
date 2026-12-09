import Link from "next/link";
import { Tag, ArrowRight } from "lucide-react";
import { fetchPublicOffersFromDb } from "@/lib/menu/repository";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import { CouponCard } from "@/components/customer/coupon-card";

export default async function OffersPage() {
  const [tenant, offersRes] = await Promise.all([
    getActiveTenant(),
    fetchPublicOffersFromDb(),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#C2410C]">
            <Tag className="h-3.5 w-3.5" />
            Save on Every Order
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-stone-900">
            Active Offers & Coupons
          </h1>
          <p className="text-sm text-stone-600">
            Verified deals for {tenant.restaurant.name}. Apply any eligible code
            at checkout.
          </p>
        </div>

        <Link
          href="/menu"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#C2410C] hover:underline"
        >
          Browse Menu
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {!tenant.connected ? (
        <DatabaseSetupNotice section="Offers & Coupons" />
      ) : offersRes.offers.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-600">
          No active public offers at the moment. Check back soon!
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {offersRes.offers.map((offer) => (
            <CouponCard key={offer.id} offer={offer} />
          ))}
        </div>
      )}
    </div>
  );
}
