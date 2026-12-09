-- =============================================================================
-- Migration 0003: Orders, Kitchen Statuses, Automatic Billing, Invoices & Payments
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. orders
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_number TEXT NOT NULL UNIQUE,
  order_type TEXT NOT NULL CHECK (order_type IN ('dine_in', 'takeaway', 'delivery')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'accepted', 'preparing', 'ready', 'served', 'completed', 'cancelled')
  ),
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  guest_session_hash TEXT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  table_id UUID REFERENCES public.dining_tables(id) ON DELETE SET NULL,
  table_session_id UUID REFERENCES public.table_sessions(id) ON DELETE SET NULL,
  delivery_address JSONB,
  subtotal NUMERIC(12,2) NOT NULL CHECK (subtotal >= 0),
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (discount_amount >= 0),
  loyalty_discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (loyalty_discount_amount >= 0),
  loyalty_points_redeemed INTEGER NOT NULL DEFAULT 0 CHECK (loyalty_points_redeemed >= 0),
  loyalty_points_earned INTEGER NOT NULL DEFAULT 0 CHECK (loyalty_points_earned >= 0),
  coupon_id UUID, -- FK added in migration 0004 after coupons table creation
  coupon_code TEXT,
  taxable_amount NUMERIC(12,2) NOT NULL CHECK (taxable_amount >= 0),
  cgst_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (cgst_amount >= 0),
  sgst_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (sgst_amount >= 0),
  service_charge_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (service_charge_amount >= 0),
  delivery_fee_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (delivery_fee_amount >= 0),
  grand_total NUMERIC(12,2) NOT NULL CHECK (grand_total >= 0),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'partial', 'paid', 'refunded')),
  special_instructions TEXT,
  estimated_prep_minutes INTEGER NOT NULL DEFAULT 20 CHECK (estimated_prep_minutes > 0),
  idempotency_key TEXT UNIQUE,
  placed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepted_at TIMESTAMPTZ,
  ready_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  cancellation_reason TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. order_items (Immutable price & customisation snapshot)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  menu_item_id UUID REFERENCES public.menu_items(id) ON DELETE SET NULL,
  item_name TEXT NOT NULL,
  variant_name TEXT,
  addons_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  customisation_notes TEXT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(10,2) NOT NULL CHECK (unit_price >= 0),
  line_total NUMERIC(12,2) NOT NULL CHECK (line_total >= 0),
  kds_status TEXT NOT NULL DEFAULT 'queued' CHECK (kds_status IN ('queued', 'preparing', 'ready', 'served')),
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 3. order_status_history (Full lifecycle timeline)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  changed_by_staff_id UUID REFERENCES public.staff_members(id) ON DELETE SET NULL,
  note TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 4. invoices (Immutable server-generated GST invoice snapshot)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL UNIQUE,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  restaurant_snapshot JSONB NOT NULL,
  customer_snapshot JSONB NOT NULL,
  line_items_snapshot JSONB NOT NULL,
  subtotal NUMERIC(12,2) NOT NULL,
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  loyalty_discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  taxable_amount NUMERIC(12,2) NOT NULL,
  cgst_percent NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  cgst_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  sgst_percent NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  sgst_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  service_charge_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  delivery_fee_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  grand_total NUMERIC(12,2) NOT NULL,
  payment_method_summary TEXT DEFAULT 'Unpaid',
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'partial', 'paid', 'refunded')),
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Atomic per-restaurant sequential invoice number generator
CREATE OR REPLACE FUNCTION public.next_invoice_number(p_restaurant_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefix TEXT;
  v_counter BIGINT;
  v_year TEXT;
BEGIN
  UPDATE public.restaurant_settings
  SET invoice_counter = invoice_counter + 1
  WHERE restaurant_id = p_restaurant_id
  RETURNING invoice_prefix, invoice_counter INTO v_prefix, v_counter;

  IF v_prefix IS NULL THEN
    RAISE EXCEPTION 'Restaurant settings not found for restaurant_id %', p_restaurant_id;
  END IF;

  v_year := to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYYY');
  RETURN 'INV-' || v_prefix || '-' || v_year || '-' || lpad(v_counter::TEXT, 6, '0');
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. payments (Modular: Cash, Manual UPI, Card POS, Future Razorpay/UPI Gateway)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  invoice_id UUID REFERENCES public.invoices(id) ON DELETE SET NULL,
  provider TEXT NOT NULL CHECK (provider IN ('cash', 'manual_upi', 'card_pos', 'razorpay', 'upi_gateway')),
  method TEXT NOT NULL CHECK (method IN ('cash', 'upi', 'card', 'netbanking')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'captured' CHECK (status IN ('pending', 'captured', 'failed', 'refunded')),
  provider_payment_id TEXT,
  provider_order_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  recorded_by_staff_id UUID REFERENCES public.staff_members(id) ON DELETE SET NULL,
  paid_at TIMESTAMPTZ DEFAULT now(),
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
