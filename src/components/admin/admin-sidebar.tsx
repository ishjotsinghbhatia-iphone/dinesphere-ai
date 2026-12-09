"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ClipboardList,
  History,
  ChefHat,
  Utensils,
  FolderKanban,
  QrCode,
  Receipt,
  CreditCard,
  Users,
  Tag,
  Boxes,
  MessageSquareHeart,
  BarChart3,
  ShieldCheck,
  Settings,
  LogOut,
  Menu,
  X,
  ExternalLink,
} from "lucide-react";
import { hasPermission, ROLE_LABELS } from "@/lib/auth/rbac";
import type { Permission, StaffRole } from "@/types/domain";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: Permission;
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: "Operations",
    items: [
      { label: "Overview", href: "/admin", icon: LayoutDashboard, permission: "analytics:daily_summary" },
      { label: "Live Orders", href: "/admin/orders/live", icon: ClipboardList, permission: "orders:read_all" },
      { label: "Order History", href: "/admin/orders/history", icon: History, permission: "orders:read_all" },
      { label: "Kitchen Display", href: "/admin/kds", icon: ChefHat, permission: "kds:view" },
    ],
  },
  {
    title: "Catalog & Floor",
    items: [
      { label: "Menu & Availability", href: "/admin/menu", icon: Utensils, permission: "menu:read" },
      { label: "Categories", href: "/admin/categories", icon: FolderKanban, permission: "menu:read" },
      { label: "Tables & QR Codes", href: "/admin/tables", icon: QrCode, permission: "tables:read" },
      { label: "Inventory & Stock", href: "/admin/inventory", icon: Boxes, permission: "inventory:read" },
    ],
  },
  {
    title: "Billing & CRM",
    items: [
      { label: "Billing & Invoices", href: "/admin/billing", icon: Receipt, permission: "billing:read_all" },
      { label: "Payments", href: "/admin/payments", icon: CreditCard, permission: "billing:read_all" },
      { label: "Customers & Loyalty", href: "/admin/customers", icon: Users, permission: "customers:read" },
      { label: "Offers & Coupons", href: "/admin/offers", icon: Tag, permission: "coupons:read" },
      { label: "Reviews & Feedback", href: "/admin/reviews", icon: MessageSquareHeart, permission: "reviews:moderate" },
    ],
  },
  {
    title: "Insights & Admin",
    items: [
      { label: "Analytics & AI", href: "/admin/analytics", icon: BarChart3, permission: "analytics:full" },
      { label: "Staff & Audit Logs", href: "/admin/staff", icon: ShieldCheck, permission: "staff:read" },
      { label: "Settings & Demo", href: "/admin/settings", icon: Settings, permission: "settings:manage" },
    ],
  },
];

export function AdminSidebar({
  restaurantName,
  actorName,
  role,
  isAuthenticated,
}: {
  restaurantName: string;
  actorName: string;
  role: StaffRole;
  isAuthenticated: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/v1/auth/signout", { method: "POST" });
      router.push("/admin/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-16 items-center justify-between border-b border-stone-100 px-5">
        <Link href="/admin" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1C1917] text-white font-display font-bold text-sm">
            DS
          </span>
          <div className="leading-tight">
            <span className="block font-display text-sm font-bold text-stone-900">
              DineSphere Admin
            </span>
            <span className="block text-[11px] text-stone-500 truncate max-w-[140px]">
              {restaurantName}
            </span>
          </div>
        </Link>
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={() => setMobileOpen(false)}
          className="md:hidden rounded-lg p-1 text-stone-500 hover:bg-stone-100"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-4">
        {NAV_GROUPS.map((group) => {
          const allowed = group.items.filter((i) =>
            hasPermission(role, i.permission)
          );
          if (allowed.length === 0) return null;

          return (
            <div key={group.title} className="space-y-0.5">
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                {group.title}
              </p>
              {allowed.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/admin"
                    ? pathname === "/admin"
                    : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium transition-colors",
                      active
                        ? "bg-orange-50 text-[#C2410C]"
                        : "text-stone-700 hover:bg-stone-100 hover:text-stone-900"
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0",
                        active ? "text-[#C2410C]" : "text-stone-400"
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-stone-100 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-stone-800 truncate">
            {actorName}
          </span>
          <Badge variant="brand">{ROLE_LABELS[role]}</Badge>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <Link
            href="/"
            className="inline-flex items-center gap-1 font-medium text-[#C2410C] hover:underline"
          >
            Storefront
            <ExternalLink className="h-3 w-3" />
          </Link>

          {isAuthenticated ? (
            <button
              type="button"
              disabled={signingOut}
              onClick={handleSignOut}
              className="inline-flex items-center gap-1 font-medium text-stone-500 hover:text-red-600 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              {signingOut ? "..." : "Sign Out"}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div className="flex h-14 items-center justify-between border-b border-stone-200 bg-white px-4 md:hidden">
        <button
          type="button"
          aria-label="Open menu"
          onClick={() => setMobileOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg p-1.5 text-stone-700 hover:bg-stone-100"
        >
          <Menu className="h-5 w-5" />
          <span className="font-display text-sm font-bold">DineSphere Admin</span>
        </button>
        <Badge variant="brand">{ROLE_LABELS[role]}</Badge>
      </div>

      {mobileOpen ? (
        <div
          className="fixed inset-0 z-50 flex md:hidden bg-stone-950/50 backdrop-blur-xs"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="w-64 max-w-[80vw] h-full shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </div>
        </div>
      ) : null}

      <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-stone-200">
        {sidebarContent}
      </aside>
    </>
  );
}
