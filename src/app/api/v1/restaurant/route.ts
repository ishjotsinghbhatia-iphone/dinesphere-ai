import { apiOk } from "@/lib/utils";
import { getActiveTenant } from "@/lib/tenant/resolver";

export async function GET() {
  const tenant = await getActiveTenant();

  return apiOk({
    connected: tenant.connected,
    restaurant: tenant.restaurant,
    settings: {
      tax_enabled: tenant.settings.tax_enabled,
      cgst_percent: tenant.settings.cgst_percent,
      sgst_percent: tenant.settings.sgst_percent,
      service_charge_enabled: tenant.settings.service_charge_enabled,
      service_charge_percent: tenant.settings.service_charge_percent,
      dine_in_enabled: tenant.settings.dine_in_enabled,
      takeaway_enabled: tenant.settings.takeaway_enabled,
      delivery_enabled: tenant.settings.delivery_enabled,
      delivery_fee: tenant.settings.delivery_fee,
      free_delivery_threshold: tenant.settings.free_delivery_threshold,
      loyalty_enabled: tenant.settings.loyalty_enabled,
      demo_mode_enabled: tenant.settings.demo_mode_enabled,
      ai_assistant_enabled: tenant.settings.ai_assistant_enabled,
    },
  });
}
