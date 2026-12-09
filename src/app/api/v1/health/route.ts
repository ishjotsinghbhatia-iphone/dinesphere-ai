import { apiOk } from "@/lib/utils";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { isServiceRoleConfigured } from "@/lib/env";

export async function GET() {
  const tenant = await getActiveTenant();

  return apiOk({
    status: "ok",
    app: "DineSphere AI",
    phase: 1,
    timestamp: new Date().toISOString(),
    tenant: {
      slug: tenant.restaurant.slug,
      name: tenant.restaurant.name,
      currency: tenant.restaurant.currency_code,
    },
    database: {
      supabaseConfigured: tenant.configured,
      supabaseConnected: tenant.connected,
      serviceRoleConfigured: isServiceRoleConfigured(),
    },
    demoMode: tenant.settings.demo_mode_enabled,
  });
}
