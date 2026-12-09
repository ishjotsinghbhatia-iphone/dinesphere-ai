import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";
import type { RestaurantProfile, RestaurantSettings } from "@/types/domain";

export interface ActiveTenant {
  configured: boolean;
  connected: boolean;
  restaurant: RestaurantProfile;
  settings: RestaurantSettings;
}

const FALLBACK_RESTAURANT: RestaurantProfile = {
  id: "00000000-0000-4000-8000-000000000001",
  slug: "urban-zaika-cafe",
  name: "Urban Zaika Café",
  tagline: "Modern Indian Bistro & Specialty Coffee Bar",
  description:
    "Handcrafted Indian café classics, artisanal wraps, bold masala chai, and specialty cold brews — powered by DineSphere AI.",
  logo_url: null,
  cover_image_url: null,
  phone: "+91 98765 43210",
  email: "hello@urbanzaikacafe.in",
  address_line1: "42, 12th Main Road, HAL 2nd Stage",
  address_line2: "Indiranagar",
  city: "Bengaluru",
  state: "Karnataka",
  postal_code: "560038",
  gstin: "29AABCU9603R1ZM",
  fssai_number: "11226331000489",
  currency_code: "INR",
  timezone: "Asia/Kolkata",
};

const FALLBACK_SETTINGS: RestaurantSettings = {
  restaurant_id: FALLBACK_RESTAURANT.id,
  tax_enabled: true,
  cgst_percent: 2.5,
  sgst_percent: 2.5,
  service_charge_enabled: false,
  service_charge_percent: 5.0,
  dine_in_enabled: true,
  takeaway_enabled: true,
  delivery_enabled: true,
  delivery_fee: 40,
  free_delivery_threshold: 499,
  loyalty_enabled: true,
  loyalty_points_per_100_inr: 10,
  loyalty_point_value_inr: 0.5,
  loyalty_max_redeem_percent: 20,
  invoice_prefix: "UZC",
  demo_mode_enabled: publicEnv.demoModeDefault,
  ai_assistant_enabled: true,
  whatsapp_notifications_enabled: false,
};

/**
 * Resolves the active restaurant tenant (multi-tenant ready).
 * V1 resolves `NEXT_PUBLIC_DEFAULT_RESTAURANT_SLUG` ("urban-zaika-cafe").
 * Future SaaS can inspect host/subdomain or route slug here without touching downstream modules.
 */
export async function getActiveTenant(
  slugOverride?: string
): Promise<ActiveTenant> {
  const slug = slugOverride ?? publicEnv.defaultRestaurantSlug;

  if (!isSupabaseConfigured()) {
    return {
      configured: false,
      connected: false,
      restaurant: FALLBACK_RESTAURANT,
      settings: FALLBACK_SETTINGS,
    };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data: restaurant, error } = await supabase
      .from("restaurants")
      .select("*")
      .eq("slug", slug)
      .eq("is_active", true)
      .maybeSingle();

    if (error || !restaurant) {
      return {
        configured: true,
        connected: false,
        restaurant: FALLBACK_RESTAURANT,
        settings: FALLBACK_SETTINGS,
      };
    }

    const { data: settings } = await supabase
      .from("restaurant_settings")
      .select("*")
      .eq("restaurant_id", restaurant.id)
      .maybeSingle();

    return {
      configured: true,
      connected: true,
      restaurant: restaurant as RestaurantProfile,
      settings: (settings as RestaurantSettings | null) ?? {
        ...FALLBACK_SETTINGS,
        restaurant_id: restaurant.id,
      },
    };
  } catch {
    return {
      configured: true,
      connected: false,
      restaurant: FALLBACK_RESTAURANT,
      settings: FALLBACK_SETTINGS,
    };
  }
}
