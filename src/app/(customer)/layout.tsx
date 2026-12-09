import Link from "next/link";
import { UtensilsCrossed, ShieldCheck, UserCircle2, Tag, ReceiptText } from "lucide-react";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { DemoBanner } from "@/components/shared/demo-banner";
import { Badge } from "@/components/ui/badge";
import { CartProvider } from "@/components/customer/cart-provider";
import { CartDrawer } from "@/components/customer/cart-drawer";
import { CartHeaderButton } from "@/components/customer/cart-header-button";
import { MobileBottomNav } from "@/components/customer/mobile-bottom-nav";
import { AiFoodAssistant } from "@/components/customer/ai-food-assistant";

export default async function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const tenant = await getActiveTenant();
  const actor = await resolveActor(tenant.restaurant.id);

  return (
    <CartProvider>
      <div className="min-h-screen flex flex-col bg-[#FAF7F2] pb-16 md:pb-0">
        <DemoBanner
          enabled={tenant.settings.demo_mode_enabled}
          restaurantName={tenant.restaurant.name}
          dbConnected={tenant.connected}
        />

        <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-[#FAF7F2]/95 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#C2410C] text-white shadow-xs">
                <UtensilsCrossed className="h-5 w-5" />
              </span>
              <div className="leading-tight">
                <span className="block font-display text-base font-bold text-stone-900">
                  {tenant.restaurant.name}
                </span>
                <span className="block text-[11px] font-medium text-stone-500">
                  {tenant.restaurant.city ?? "Bengaluru"} • DineSphere AI
                </span>
              </div>
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              <Link
                href="/"
                className="rounded-xl px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-200/60 hover:text-stone-900 transition-colors"
              >
                Home
              </Link>
              <Link
                href="/menu"
                className="rounded-xl px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-200/60 hover:text-stone-900 transition-colors"
              >
                Digital Menu
              </Link>
              <Link
                href="/offers"
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-200/60 hover:text-stone-900 transition-colors"
              >
                <Tag className="h-3.5 w-3.5 text-[#C2410C]" />
                Offers
              </Link>
              <Link
                href="/orders"
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-200/60 hover:text-stone-900 transition-colors"
              >
                <ReceiptText className="h-3.5 w-3.5 text-stone-500" />
                Orders
              </Link>
            </nav>

            <div className="flex items-center gap-2">
              <CartHeaderButton />

              {actor.role !== "guest" ? (
                <Link href="/profile">
                  <Badge variant="brand" className="hidden sm:inline-flex">
                    <UserCircle2 className="h-3.5 w-3.5" />
                    {actor.fullName ?? actor.email ?? actor.role}
                  </Badge>
                </Link>
              ) : (
                <Link
                  href="/login"
                  className="hidden sm:inline-flex rounded-xl px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-200/60 transition-colors"
                >
                  Sign In
                </Link>
              )}

              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium text-stone-800 hover:bg-stone-50 transition-colors"
              >
                <ShieldCheck className="h-4 w-4 text-[#C2410C]" />
                <span className="hidden sm:inline">Admin</span>
              </Link>
            </div>
          </div>
        </header>

        <main className="flex-1">{children}</main>

        <footer className="border-t border-stone-200/80 bg-white py-8 text-xs text-stone-500">
          <div className="mx-auto grid max-w-7xl gap-6 px-4 sm:grid-cols-3 sm:px-6">
            <div className="space-y-1.5">
              <p className="font-display text-sm font-bold text-stone-900">
                {tenant.restaurant.name}
              </p>
              <p>{tenant.restaurant.tagline}</p>
              {tenant.restaurant.fssai_number ? (
                <p className="text-[11px] text-stone-400">
                  FSSAI Lic. {tenant.restaurant.fssai_number}
                </p>
              ) : null}
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-stone-800">Visit Us</p>
              <p>
                {tenant.restaurant.address_line1}
                {tenant.restaurant.address_line2
                  ? `, ${tenant.restaurant.address_line2}`
                  : ""}
              </p>
              <p>
                {tenant.restaurant.city}, {tenant.restaurant.state}{" "}
                {tenant.restaurant.postal_code}
              </p>
              {tenant.restaurant.phone ? <p>{tenant.restaurant.phone}</p> : null}
            </div>
            <div className="space-y-1 sm:text-right">
              <p className="font-semibold text-stone-800">Ordering Hours</p>
              <p>Mon–Thu & Sun: 9:00 AM – 11:00 PM</p>
              <p>Fri–Sat: 9:00 AM – 11:30 PM</p>
              <p className="pt-1 text-stone-400">
                Powered by DineSphere AI • INR ₹
              </p>
            </div>
          </div>
        </footer>

        <CartDrawer />
        <AiFoodAssistant
          enabled={tenant.settings.ai_assistant_enabled}
          restaurantName={tenant.restaurant.name}
        />
        <MobileBottomNav />
      </div>
    </CartProvider>
  );
}
