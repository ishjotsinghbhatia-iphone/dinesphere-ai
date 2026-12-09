-- =============================================================================
-- Migration 0006: Row Level Security (RLS), Helper Functions, Indexes & Realtime
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Security-Definer RBAC Helpers
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_staff_role(p_restaurant_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.staff_members
  WHERE restaurant_id = p_restaurant_id
    AND auth_user_id = auth.uid()
    AND is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_staff_with_role(p_restaurant_id UUID, p_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_members
    WHERE restaurant_id = p_restaurant_id
      AND auth_user_id = auth.uid()
      AND is_active = true
      AND role = ANY(p_roles)
  );
$$;

-- -----------------------------------------------------------------------------
-- 2. Enable RLS on ALL domain tables
-- -----------------------------------------------------------------------------
ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_item_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_item_addons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dining_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.table_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_item_ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 3. Public Read Policies (Safe storefront catalog only)
-- -----------------------------------------------------------------------------
CREATE POLICY "Public can read active restaurants"
  ON public.restaurants FOR SELECT
  USING (is_active = true);

CREATE POLICY "Owner can update restaurant"
  ON public.restaurants FOR UPDATE
  USING (public.is_staff_with_role(id, ARRAY['owner']));

CREATE POLICY "Public can read safe restaurant settings"
  ON public.restaurant_settings FOR SELECT
  USING (true);

CREATE POLICY "Owner can update restaurant settings"
  ON public.restaurant_settings FOR UPDATE
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner']));

CREATE POLICY "Public can read active categories"
  ON public.menu_categories FOR SELECT
  USING (is_active = true OR public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager', 'cashier', 'kitchen']));

CREATE POLICY "Manager and owner manage categories"
  ON public.menu_categories FOR ALL
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager']));

CREATE POLICY "Public can read menu items"
  ON public.menu_items FOR SELECT
  USING (true);

CREATE POLICY "Manager and owner manage menu items"
  ON public.menu_items FOR ALL
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager']));

CREATE POLICY "Kitchen can toggle menu availability"
  ON public.menu_items FOR UPDATE
  USING (public.is_staff_with_role(restaurant_id, ARRAY['kitchen']));

CREATE POLICY "Public can read variants"
  ON public.menu_item_variants FOR SELECT USING (true);

CREATE POLICY "Manager and owner manage variants"
  ON public.menu_item_variants FOR ALL
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager']));

CREATE POLICY "Public can read addons"
  ON public.menu_item_addons FOR SELECT USING (true);

CREATE POLICY "Manager and owner manage addons"
  ON public.menu_item_addons FOR ALL
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager']));

CREATE POLICY "Public can read published reviews"
  ON public.reviews FOR SELECT
  USING (is_published = true OR public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager']));

CREATE POLICY "Manager and owner manage reviews"
  ON public.reviews FOR ALL
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager']));

CREATE POLICY "Public can read active public coupons"
  ON public.coupons FOR SELECT
  USING (
    (is_active = true AND is_public = true)
    OR public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager', 'cashier'])
  );

CREATE POLICY "Manager and owner manage coupons"
  ON public.coupons FOR ALL
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager']));

-- -----------------------------------------------------------------------------
-- 4. Staff, Tables, Orders, Billing & Payments Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "Staff can read own profile and owner/manager read team"
  ON public.staff_members FOR SELECT
  USING (
    auth_user_id = auth.uid()
    OR public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager'])
  );

CREATE POLICY "Owner manages staff"
  ON public.staff_members FOR ALL
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner']));

CREATE POLICY "Staff read dining tables"
  ON public.dining_tables FOR SELECT
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager', 'cashier', 'kitchen']));

CREATE POLICY "Manager and owner manage dining tables"
  ON public.dining_tables FOR ALL
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager']));

CREATE POLICY "Cashier updates dining table status"
  ON public.dining_tables FOR UPDATE
  USING (public.is_staff_with_role(restaurant_id, ARRAY['cashier']));

CREATE POLICY "Staff read and manage table sessions"
  ON public.table_sessions FOR ALL
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager', 'cashier']));

CREATE POLICY "Customer reads own profile"
  ON public.customers FOR SELECT
  USING (
    auth_user_id = auth.uid()
    OR public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager', 'cashier'])
  );

CREATE POLICY "Customer updates own profile"
  ON public.customers FOR UPDATE
  USING (auth_user_id = auth.uid());

CREATE POLICY "Customer manages own addresses"
  ON public.customer_addresses FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.customers c
      WHERE c.id = customer_id AND c.auth_user_id = auth.uid()
    )
    OR public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager'])
  );

CREATE POLICY "Customer reads own orders and staff reads restaurant orders"
  ON public.orders FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.customers c
      WHERE c.id = customer_id AND c.auth_user_id = auth.uid()
    )
    OR public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager', 'cashier', 'kitchen'])
  );

CREATE POLICY "Staff updates restaurant orders"
  ON public.orders FOR UPDATE
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager', 'cashier', 'kitchen']));

CREATE POLICY "Customer reads own order items and staff reads all"
  ON public.order_items FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      JOIN public.customers c ON c.id = o.customer_id
      WHERE o.id = order_id AND c.auth_user_id = auth.uid()
    )
    OR public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager', 'cashier', 'kitchen'])
  );

CREATE POLICY "Staff updates KDS order items"
  ON public.order_items FOR UPDATE
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager', 'kitchen']));

CREATE POLICY "Customer reads own order status history and staff reads all"
  ON public.order_status_history FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      JOIN public.customers c ON c.id = o.customer_id
      WHERE o.id = order_id AND c.auth_user_id = auth.uid()
    )
    OR public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager', 'cashier', 'kitchen'])
  );

CREATE POLICY "Customer reads own invoices and staff reads all"
  ON public.invoices FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      JOIN public.customers c ON c.id = o.customer_id
      WHERE o.id = order_id AND c.auth_user_id = auth.uid()
    )
    OR public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager', 'cashier'])
  );

CREATE POLICY "Cashier manager owner read and record payments"
  ON public.payments FOR ALL
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager', 'cashier']));

CREATE POLICY "Staff read coupon redemptions"
  ON public.coupon_redemptions FOR SELECT
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager', 'cashier']));

-- -----------------------------------------------------------------------------
-- 5. Loyalty, Inventory, AI & Audit Policies
-- -----------------------------------------------------------------------------
CREATE POLICY "Customer reads own loyalty account and staff reads all"
  ON public.loyalty_accounts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.customers c
      WHERE c.id = customer_id AND c.auth_user_id = auth.uid()
    )
    OR public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager', 'cashier'])
  );

CREATE POLICY "Customer reads own loyalty transactions and staff reads all"
  ON public.loyalty_transactions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.loyalty_accounts la
      JOIN public.customers c ON c.id = la.customer_id
      WHERE la.id = loyalty_account_id AND c.auth_user_id = auth.uid()
    )
    OR public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager', 'cashier'])
  );

CREATE POLICY "Staff read inventory"
  ON public.inventory_items FOR SELECT
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager', 'kitchen']));

CREATE POLICY "Manager and owner manage inventory"
  ON public.inventory_items FOR ALL
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager']));

CREATE POLICY "Staff manage menu ingredients"
  ON public.menu_item_ingredients FOR ALL
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager']));

CREATE POLICY "Kitchen manager owner access inventory transactions"
  ON public.inventory_transactions FOR ALL
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager', 'kitchen']));

CREATE POLICY "Customer accesses own AI conversations"
  ON public.ai_conversations FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.customers c
      WHERE c.id = customer_id AND c.auth_user_id = auth.uid()
    )
    OR public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager'])
  );

CREATE POLICY "Customer accesses own AI messages"
  ON public.ai_messages FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.ai_conversations ac
      JOIN public.customers c ON c.id = ac.customer_id
      WHERE ac.id = conversation_id AND c.auth_user_id = auth.uid()
    )
    OR public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager'])
  );

CREATE POLICY "Manager and owner read audit logs"
  ON public.audit_logs FOR SELECT
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager']));

CREATE POLICY "Manager and owner read notification logs"
  ON public.notification_logs FOR SELECT
  USING (public.is_staff_with_role(restaurant_id, ARRAY['owner', 'manager']));

-- -----------------------------------------------------------------------------
-- 6. Performance Indexes
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_menu_items_restaurant_category ON public.menu_items(restaurant_id, category_id, is_available);
CREATE INDEX IF NOT EXISTS idx_menu_items_name_trgm ON public.menu_items USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_orders_restaurant_status ON public.orders(restaurant_id, status, placed_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_restaurant_demo ON public.orders(restaurant_id, is_demo, placed_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_table_session ON public.orders(table_session_id) WHERE table_session_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_guest_hash ON public.orders(guest_session_hash) WHERE guest_session_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_menu_item ON public.order_items(restaurant_id, menu_item_id);
CREATE INDEX IF NOT EXISTS idx_payments_order ON public.payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_restaurant_paid_at ON public.payments(restaurant_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_customers_restaurant_segment ON public.customers(restaurant_id, segment);
CREATE INDEX IF NOT EXISTS idx_ai_messages_conversation ON public.ai_messages(conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_restaurant_created ON public.audit_logs(restaurant_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 7. Supabase Realtime Publication Setup
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.order_items;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.dining_tables;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.table_sessions;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
