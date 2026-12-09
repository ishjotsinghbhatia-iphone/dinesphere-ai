import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { isStaffRole } from "@/lib/auth/rbac";
import { DemoBanner } from "@/components/shared/demo-banner";
import { AdminSidebar } from "@/components/admin/admin-sidebar";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const tenant = await getActiveTenant();
  const actor = await resolveActor(tenant.restaurant.id);

  // When Supabase is connected, strictly enforce authenticated staff role.
  if (tenant.configured && !isStaffRole(actor.role)) {
    redirect("/admin/login");
  }

  const effectiveRole = isStaffRole(actor.role) ? actor.role : "owner";

  return (
    <div className="min-h-screen flex flex-col bg-stone-50">
      <DemoBanner
        enabled={tenant.settings.demo_mode_enabled}
        restaurantName={tenant.restaurant.name}
        dbConnected={tenant.connected}
      />

      <div className="flex flex-1 flex-col md:flex-row">
        <AdminSidebar
          restaurantName={tenant.restaurant.name}
          actorName={actor.fullName ?? actor.email ?? "Setup Preview"}
          role={effectiveRole}
          isAuthenticated={Boolean(actor.authUserId)}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-x-hidden">
          {!tenant.configured ? (
            <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <ShieldAlert className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  Supabase Auth & Database Not Connected Yet
                </p>
                <p className="text-xs text-amber-900 mt-0.5">
                  Copy <code>.env.example</code> to <code>.env.local</code>, add
                  your Supabase project keys, apply{" "}
                  <code>supabase/migrations/0001</code>–<code>0006</code>, and
                  run <code>npm run seed:demo</code>. Once connected,{" "}
                  <code>/admin</code> strictly enforces staff RBAC login.
                </p>
              </div>
            </div>
          ) : null}
          {children}
        </main>
      </div>
    </div>
  );
}
