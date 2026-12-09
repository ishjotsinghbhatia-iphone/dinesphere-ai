-- =============================================================================
-- Migration 0001: Core Multi-Tenant Restaurant, Settings, Staff & Customers
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- Shared updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. restaurants (Tenant root table — V1 serves Urban Zaika Café; SaaS-ready)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.restaurants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  tagline TEXT,
  description TEXT,
  logo_url TEXT,
  cover_image_url TEXT,
  phone TEXT,
  email TEXT,
  address_line1 TEXT,
  address_line2 TEXT,
  city TEXT,
  state TEXT,
  postal_code TEXT,
  gstin TEXT,
  fssai_number TEXT,
  currency_code TEXT NOT NULL DEFAULT 'INR',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_restaurants_updated_at
  BEFORE UPDATE ON public.restaurants
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. restaurant_settings (Billing, GST, Service Charge, Delivery, Demo Mode)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.restaurant_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL UNIQUE REFERENCES public.restaurants(id) ON DELETE CASCADE,
  tax_enabled BOOLEAN NOT NULL DEFAULT true,
  cgst_percent NUMERIC(5,2) NOT NULL DEFAULT 2.50 CHECK (cgst_percent >= 0 AND cgst_percent <= 50),
  sgst_percent NUMERIC(5,2) NOT NULL DEFAULT 2.50 CHECK (sgst_percent >= 0 AND sgst_percent <= 50),
  service_charge_enabled BOOLEAN NOT NULL DEFAULT false,
  service_charge_percent NUMERIC(5,2) NOT NULL DEFAULT 5.00 CHECK (service_charge_percent >= 0 AND service_charge_percent <= 25),
  dine_in_enabled BOOLEAN NOT NULL DEFAULT true,
  takeaway_enabled BOOLEAN NOT NULL DEFAULT true,
  delivery_enabled BOOLEAN NOT NULL DEFAULT true,
  delivery_fee NUMERIC(10,2) NOT NULL DEFAULT 40.00 CHECK (delivery_fee >= 0),
  free_delivery_threshold NUMERIC(10,2) NOT NULL DEFAULT 499.00 CHECK (free_delivery_threshold >= 0),
  loyalty_enabled BOOLEAN NOT NULL DEFAULT true,
  loyalty_points_per_100_inr INTEGER NOT NULL DEFAULT 10 CHECK (loyalty_points_per_100_inr >= 0),
  loyalty_point_value_inr NUMERIC(6,2) NOT NULL DEFAULT 0.50 CHECK (loyalty_point_value_inr >= 0),
  loyalty_max_redeem_percent INTEGER NOT NULL DEFAULT 20 CHECK (loyalty_max_redeem_percent >= 0 AND loyalty_max_redeem_percent <= 100),
  operating_hours JSONB NOT NULL DEFAULT '{
    "mon": {"open": "09:00", "close": "23:00", "closed": false},
    "tue": {"open": "09:00", "close": "23:00", "closed": false},
    "wed": {"open": "09:00", "close": "23:00", "closed": false},
    "thu": {"open": "09:00", "close": "23:00", "closed": false},
    "fri": {"open": "09:00", "close": "23:30", "closed": false},
    "sat": {"open": "09:00", "close": "23:30", "closed": false},
    "sun": {"open": "09:00", "close": "23:00", "closed": false}
  }'::jsonb,
  invoice_prefix TEXT NOT NULL DEFAULT 'UZC',
  invoice_counter BIGINT NOT NULL DEFAULT 0,
  demo_mode_enabled BOOLEAN NOT NULL DEFAULT true,
  ai_assistant_enabled BOOLEAN NOT NULL DEFAULT true,
  whatsapp_notifications_enabled BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_restaurant_settings_updated_at
  BEFORE UPDATE ON public.restaurant_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. staff_members (RBAC per restaurant: owner, manager, cashier, kitchen)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  auth_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('owner', 'manager', 'cashier', 'kitchen')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, auth_user_id)
);

CREATE TRIGGER trg_staff_members_updated_at
  BEFORE UPDATE ON public.staff_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. customers (Authenticated + Guest CRM profiles per restaurant)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi', 'hinglish', 'pa')),
  dietary_preferences TEXT[] NOT NULL DEFAULT '{}',
  allergens TEXT[] NOT NULL DEFAULT '{}',
  spice_preference TEXT DEFAULT 'medium' CHECK (spice_preference IN ('mild', 'medium', 'spicy', 'extra_spicy')),
  segment TEXT NOT NULL DEFAULT 'new' CHECK (segment IN ('new', 'regular', 'vip', 'at_risk')),
  total_orders INTEGER NOT NULL DEFAULT 0 CHECK (total_orders >= 0),
  total_spent NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (total_spent >= 0),
  last_order_at TIMESTAMPTZ,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_customers_restaurant_auth_user
  ON public.customers(restaurant_id, auth_user_id)
  WHERE auth_user_id IS NOT NULL;

CREATE TRIGGER trg_customers_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. customer_addresses (Saved delivery addresses)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customer_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'Home',
  address_line1 TEXT NOT NULL,
  address_line2 TEXT,
  landmark TEXT,
  city TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
