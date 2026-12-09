import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { DEMO_RESTAURANT, DEMO_STAFF } from "../../../supabase/seed/demo-catalog";
import { generateSyntheticDemoDataset } from "../../../supabase/seed/demo-generator";

/**
 * FK-safe child-to-parent order for deleting synthetic (`is_demo = true`) rows.
 * Genuine live rows (`is_demo = false`) are NEVER deleted during a demo reset.
 */
export const DEMO_RESET_DELETE_ORDER = [
  "ai_messages",
  "ai_conversations",
  "reviews",
  "coupon_redemptions",
  "loyalty_transactions",
  "loyalty_accounts",
  "payments",
  "invoices",
  "order_status_history",
  "order_items",
  "orders",
  "table_sessions",
  "inventory_transactions",
  "inventory_items",
  "coupons",
  "menu_item_addons",
  "menu_item_variants",
  "menu_items",
  "menu_categories",
  "dining_tables",
  "customers",
] as const;

export interface SeedSummary {
  restaurantId: string;
  restaurantName: string;
  counts: {
    categories: number;
    menuItems: number;
    tables: number;
    coupons: number;
    inventory: number;
    customers: number;
    orders: number;
    reviews: number;
    staffProvisioned: number;
  };
}

function chunkArray<T>(items: T[], size = 100): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * Safely deletes ONLY synthetic (`is_demo = true`) records for a restaurant.
 * Genuine live transactions (`is_demo = false`) remain untouched.
 */
export async function deleteDemoDataOnly(restaurantId: string): Promise<void> {
  const admin = createSupabaseAdminClient();

  for (const table of DEMO_RESET_DELETE_ORDER) {
    const { error } = await admin
      .from(table)
      .delete()
      .eq("restaurant_id", restaurantId)
      .eq("is_demo", true);

    if (error) {
      throw new Error(`Failed clearing demo rows in ${table}: ${error.message}`);
    }
  }
}

/**
 * Idempotently seeds the complete Urban Zaika Café demo dataset into Supabase PostgreSQL.
 */
export async function seedDemoData(options?: {
  resetFirst?: boolean;
  demoStaffPassword?: string;
}): Promise<SeedSummary> {
  const admin = createSupabaseAdminClient();
  const password =
    options?.demoStaffPassword ??
    process.env.DEMO_ADMIN_PASSWORD ??
    "ZaikaDemo@2026";

  // 1. Upsert Restaurant root tenant
  const { data: restaurant, error: restErr } = await admin
    .from("restaurants")
    .upsert(DEMO_RESTAURANT, { onConflict: "slug" })
    .select("id, name")
    .single();

  if (restErr || !restaurant) {
    throw new Error(`Failed to upsert restaurant: ${restErr?.message}`);
  }

  const restaurantId = restaurant.id;

  // 2. Upsert Restaurant Settings
  const { error: settingsErr } = await admin
    .from("restaurant_settings")
    .upsert(
      {
        restaurant_id: restaurantId,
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
        invoice_counter: 300,
        demo_mode_enabled: true,
        ai_assistant_enabled: true,
      },
      { onConflict: "restaurant_id" }
    );

  if (settingsErr) {
    throw new Error(`Failed to upsert restaurant_settings: ${settingsErr.message}`);
  }

  // Optional clean reset of demo rows only (never touches live is_demo=false rows)
  if (options?.resetFirst) {
    await deleteDemoDataOnly(restaurantId);
  }

  // 3. Provision Demo Staff Accounts via Supabase Auth Admin API
  let staffProvisioned = 0;
  const { data: existingUsersPage } = await admin.auth.admin.listUsers({
    perPage: 200,
  });
  const existingByEmail = new Map(
    (existingUsersPage?.users ?? []).map((u) => [u.email?.toLowerCase(), u.id])
  );

  for (const staff of DEMO_STAFF) {
    let authUserId = existingByEmail.get(staff.email.toLowerCase());
    if (!authUserId) {
      const { data: created, error: createErr } =
        await admin.auth.admin.createUser({
          email: staff.email,
          password,
          email_confirm: true,
          user_metadata: { full_name: staff.full_name, role: staff.role },
        });
      if (createErr || !created.user) {
        throw new Error(
          `Failed creating demo staff auth user ${staff.email}: ${createErr?.message}`
        );
      }
      authUserId = created.user.id;
    }

    const { error: staffErr } = await admin.from("staff_members").upsert(
      {
        restaurant_id: restaurantId,
        auth_user_id: authUserId,
        full_name: staff.full_name,
        email: staff.email,
        phone: staff.phone,
        role: staff.role,
        is_active: true,
        is_demo: true,
      },
      { onConflict: "restaurant_id,auth_user_id" }
    );

    if (staffErr) {
      throw new Error(`Failed upserting staff ${staff.email}: ${staffErr.message}`);
    }
    staffProvisioned++;
  }

  // Generate deterministic dataset
  const dataset = generateSyntheticDemoDataset();

  // 4. Categories (8)
  const { data: insertedCategories, error: catErr } = await admin
    .from("menu_categories")
    .upsert(
      dataset.categories.map((c) => ({
        restaurant_id: restaurantId,
        ...c,
        is_active: true,
        is_demo: true,
      })),
      { onConflict: "restaurant_id,slug" }
    )
    .select("id, slug");

  if (catErr || !insertedCategories) {
    throw new Error(`Failed seeding menu_categories: ${catErr?.message}`);
  }
  const categoryIdBySlug = new Map(
    insertedCategories.map((c) => [c.slug as string, c.id as string])
  );

  // 5. Menu Items (50) + Variants + Addons
  const { data: insertedItems, error: itemErr } = await admin
    .from("menu_items")
    .upsert(
      dataset.menuItems.map((m, idx) => ({
        restaurant_id: restaurantId,
        category_id: categoryIdBySlug.get(m.category_slug),
        name: m.name,
        slug: m.slug,
        description: m.description,
        base_price: m.base_price,
        image_url: m.image_url,
        dietary_type: m.dietary_type,
        spice_level: m.spice_level,
        ingredients: m.ingredients,
        allergens: m.allergens,
        allergen_verified: true,
        dietary_tags: m.dietary_tags,
        calories: m.calories,
        prep_time_minutes: m.prep_time_minutes,
        is_available: m.is_available,
        is_featured: m.is_featured,
        is_bestseller: m.is_bestseller,
        popularity_score: m.popularity_score,
        serving_size: m.serving_size,
        sort_order: idx + 1,
        is_demo: true,
      })),
      { onConflict: "restaurant_id,slug" }
    )
    .select("id, slug");

  if (itemErr || !insertedItems) {
    throw new Error(`Failed seeding menu_items: ${itemErr?.message}`);
  }
  const itemIdBySlug = new Map(
    insertedItems.map((m) => [m.slug as string, m.id as string])
  );

  // Clear old demo variants/addons to avoid duplicates on idempotent re-run
  await admin
    .from("menu_item_variants")
    .delete()
    .eq("restaurant_id", restaurantId)
    .eq("is_demo", true);
  await admin
    .from("menu_item_addons")
    .delete()
    .eq("restaurant_id", restaurantId)
    .eq("is_demo", true);

  const variantRows: Record<string, unknown>[] = [];
  const addonRows: Record<string, unknown>[] = [];
  for (const m of dataset.menuItems) {
    const menuItemId = itemIdBySlug.get(m.slug);
    if (!menuItemId) continue;

    (m.variants ?? []).forEach((v, i) => {
      variantRows.push({
        restaurant_id: restaurantId,
        menu_item_id: menuItemId,
        name: v.name,
        price_delta: v.price_delta,
        is_default: Boolean(v.is_default),
        is_available: true,
        sort_order: i + 1,
        is_demo: true,
      });
    });

    (m.addons ?? []).forEach((a) => {
      addonRows.push({
        restaurant_id: restaurantId,
        menu_item_id: menuItemId,
        group_name: a.group_name,
        name: a.name,
        price: a.price,
        is_veg: a.is_veg,
        is_available: true,
        max_selectable: 1,
        is_demo: true,
      });
    });
  }

  if (variantRows.length > 0) {
    const { error } = await admin.from("menu_item_variants").insert(variantRows);
    if (error) throw new Error(`Failed seeding variants: ${error.message}`);
  }
  if (addonRows.length > 0) {
    const { error } = await admin.from("menu_item_addons").insert(addonRows);
    if (error) throw new Error(`Failed seeding addons: ${error.message}`);
  }

  // 6. Dining Tables (20)
  const { error: tablesErr } = await admin.from("dining_tables").upsert(
    dataset.tables.map((t) => ({
      id: t.id,
      restaurant_id: restaurantId,
      table_number: t.table_number,
      label: t.label,
      zone: t.zone,
      capacity: t.capacity,
      qr_token: t.qr_token,
      status: t.status,
      is_demo: true,
    })),
    { onConflict: "restaurant_id,table_number" }
  );
  if (tablesErr) {
    throw new Error(`Failed seeding dining_tables: ${tablesErr.message}`);
  }

  // 7. Coupons (10)
  const now = Date.now();
  const { data: insertedCoupons, error: couponsErr } = await admin
    .from("coupons")
    .upsert(
      dataset.coupons.map((c) => ({
        restaurant_id: restaurantId,
        code: c.code,
        title: c.title,
        description: c.description,
        discount_type: c.discount_type,
        discount_value: c.discount_value,
        max_discount_amount: c.max_discount_amount,
        min_order_amount: c.min_order_amount,
        applicable_order_types: c.applicable_order_types,
        usage_limit: c.usage_limit,
        per_customer_limit: c.per_customer_limit,
        valid_from: new Date(now - 30 * 86400000).toISOString(),
        valid_until: new Date(now + c.days_until_expiry * 86400000).toISOString(),
        is_active: c.is_active,
        is_public: c.is_public,
        is_demo: true,
      })),
      { onConflict: "restaurant_id,code" }
    )
    .select("id, code");

  if (couponsErr || !insertedCoupons) {
    throw new Error(`Failed seeding coupons: ${couponsErr?.message}`);
  }
  const couponIdByCode = new Map(
    insertedCoupons.map((c) => [c.code as string, c.id as string])
  );

  // 8. Inventory (25)
  const { error: invErr } = await admin.from("inventory_items").upsert(
    dataset.inventory.map((inv) => ({
      restaurant_id: restaurantId,
      ...inv,
      is_active: true,
      is_demo: true,
    })),
    { onConflict: "restaurant_id,sku" }
  );
  if (invErr) {
    throw new Error(`Failed seeding inventory_items: ${invErr.message}`);
  }

  // 9. Customers (100) + Loyalty Accounts
  const { error: custErr } = await admin.from("customers").upsert(
    dataset.customers.map((c) => ({
      id: c.id,
      restaurant_id: restaurantId,
      full_name: c.full_name,
      email: c.email,
      phone: c.phone,
      preferred_language: c.preferred_language,
      dietary_preferences: c.dietary_preferences,
      allergens: c.allergens,
      spice_preference: c.spice_preference,
      segment: c.segment,
      total_orders: c.total_orders,
      total_spent: c.total_spent,
      last_order_at: c.last_order_at,
      is_demo: true,
    })),
    { onConflict: "id" }
  );
  if (custErr) {
    throw new Error(`Failed seeding customers: ${custErr.message}`);
  }

  const { error: loyaltyErr } = await admin.from("loyalty_accounts").upsert(
    dataset.customers.map((c) => ({
      restaurant_id: restaurantId,
      customer_id: c.id,
      points_balance: c.loyalty_points,
      lifetime_earned: c.loyalty_points,
      lifetime_redeemed: 0,
      tier: c.loyalty_tier,
      is_demo: true,
    })),
    { onConflict: "customer_id" }
  );
  if (loyaltyErr) {
    throw new Error(`Failed seeding loyalty_accounts: ${loyaltyErr.message}`);
  }

  // 10. Historical Orders (300) + Order Items + Invoices + Payments + Coupon Redemptions
  // Remove previous demo orders first so child rows remain cleanly synchronized
  await admin
    .from("orders")
    .delete()
    .eq("restaurant_id", restaurantId)
    .eq("is_demo", true);

  const orderPayloads = dataset.orders.map((o) => ({
    id: o.id,
    restaurant_id: restaurantId,
    order_number: o.order_number,
    order_type: o.order_type,
    status: o.status,
    customer_id: o.customer_id,
    customer_name: o.customer_name,
    customer_phone: o.customer_phone,
    table_id: o.table_id,
    subtotal: o.subtotal,
    discount_amount: o.discount_amount,
    coupon_id: o.coupon_code ? couponIdByCode.get(o.coupon_code) ?? null : null,
    coupon_code: o.coupon_code,
    taxable_amount: o.taxable_amount,
    cgst_amount: o.cgst_amount,
    sgst_amount: o.sgst_amount,
    service_charge_amount: o.service_charge_amount,
    delivery_fee_amount: o.delivery_fee_amount,
    grand_total: o.grand_total,
    payment_status: o.payment_status,
    special_instructions: o.special_instructions,
    estimated_prep_minutes: o.estimated_prep_minutes,
    placed_at: o.placed_at,
    completed_at: o.completed_at,
    is_demo: true,
  }));

  for (const batch of chunkArray(orderPayloads, 100)) {
    const { error } = await admin.from("orders").insert(batch);
    if (error) throw new Error(`Failed seeding orders: ${error.message}`);
  }

  const orderItemRows = dataset.orders.flatMap((o) =>
    o.items.map((item) => ({
      restaurant_id: restaurantId,
      order_id: o.id,
      menu_item_id: itemIdBySlug.get(item.menu_item_slug) ?? null,
      item_name: item.item_name,
      variant_name: item.variant_name,
      quantity: item.quantity,
      unit_price: item.unit_price,
      line_total: item.line_total,
      kds_status: o.status === "completed" ? "served" : "queued",
      is_demo: true,
    }))
  );

  for (const batch of chunkArray(orderItemRows, 150)) {
    const { error } = await admin.from("order_items").insert(batch);
    if (error) throw new Error(`Failed seeding order_items: ${error.message}`);
  }

  const invoiceRows = dataset.orders.map((o) => ({
    restaurant_id: restaurantId,
    order_id: o.id,
    invoice_number: o.invoice_number,
    issued_at: o.placed_at,
    restaurant_snapshot: {
      name: DEMO_RESTAURANT.name,
      address: `${DEMO_RESTAURANT.address_line1}, ${DEMO_RESTAURANT.address_line2}, ${DEMO_RESTAURANT.city}`,
      gstin: DEMO_RESTAURANT.gstin,
      fssai: DEMO_RESTAURANT.fssai_number,
      phone: DEMO_RESTAURANT.phone,
    },
    customer_snapshot: {
      name: o.customer_name,
      phone: o.customer_phone,
      order_type: o.order_type,
    },
    line_items_snapshot: o.items,
    subtotal: o.subtotal,
    discount_amount: o.discount_amount,
    loyalty_discount_amount: 0,
    taxable_amount: o.taxable_amount,
    cgst_percent: 2.5,
    cgst_amount: o.cgst_amount,
    sgst_percent: 2.5,
    sgst_amount: o.sgst_amount,
    service_charge_amount: o.service_charge_amount,
    delivery_fee_amount: o.delivery_fee_amount,
    grand_total: o.grand_total,
    payment_method_summary:
      o.payment_status === "paid" ? o.payment_method.toUpperCase() : "Unpaid",
    payment_status: o.payment_status,
    is_demo: true,
  }));

  const invoiceIdByOrderId = new Map<string, string>();
  for (const batch of chunkArray(invoiceRows, 100)) {
    const { data, error } = await admin
      .from("invoices")
      .insert(batch)
      .select("id, order_id");
    if (error) throw new Error(`Failed seeding invoices: ${error.message}`);
    (data ?? []).forEach((inv) =>
      invoiceIdByOrderId.set(inv.order_id as string, inv.id as string)
    );
  }

  const paymentRows = dataset.orders
    .filter((o) => o.payment_status === "paid")
    .map((o) => ({
      restaurant_id: restaurantId,
      order_id: o.id,
      invoice_id: invoiceIdByOrderId.get(o.id) ?? null,
      provider: o.payment_provider,
      method: o.payment_method,
      amount: o.grand_total,
      status: "captured",
      provider_payment_id:
        o.payment_method === "upi" ? `UTR${o.order_number.replace(/\D/g, "")}` : null,
      paid_at: o.completed_at ?? o.placed_at,
      is_demo: true,
    }));

  for (const batch of chunkArray(paymentRows, 100)) {
    const { error } = await admin.from("payments").insert(batch);
    if (error) throw new Error(`Failed seeding payments: ${error.message}`);
  }

  const couponRedemptionRows = dataset.orders
    .filter((o) => o.coupon_code && o.discount_amount > 0)
    .map((o) => ({
      restaurant_id: restaurantId,
      coupon_id: couponIdByCode.get(o.coupon_code!),
      order_id: o.id,
      customer_id: o.customer_id,
      discount_applied: o.discount_amount,
      redeemed_at: o.placed_at,
      is_demo: true,
    }))
    .filter((r) => Boolean(r.coupon_id));

  if (couponRedemptionRows.length > 0) {
    const { error } = await admin
      .from("coupon_redemptions")
      .insert(couponRedemptionRows);
    if (error) {
      throw new Error(`Failed seeding coupon_redemptions: ${error.message}`);
    }
  }

  // 11. Reviews (50)
  const { error: reviewsErr } = await admin.from("reviews").upsert(
    dataset.reviews.map((r) => ({
      id: r.id,
      restaurant_id: restaurantId,
      order_id: r.order_id,
      customer_id: r.customer_id,
      menu_item_id: itemIdBySlug.get(r.menu_item_slug) ?? null,
      reviewer_name: r.reviewer_name,
      rating: r.rating,
      food_rating: r.food_rating,
      service_rating: r.service_rating,
      comment: r.comment,
      is_published: true,
      is_demo: true,
      created_at: r.created_at,
    })),
    { onConflict: "id" }
  );
  if (reviewsErr) {
    throw new Error(`Failed seeding reviews: ${reviewsErr.message}`);
  }

  return {
    restaurantId,
    restaurantName: restaurant.name,
    counts: {
      categories: dataset.categories.length,
      menuItems: dataset.menuItems.length,
      tables: dataset.tables.length,
      coupons: dataset.coupons.length,
      inventory: dataset.inventory.length,
      customers: dataset.customers.length,
      orders: dataset.orders.length,
      reviews: dataset.reviews.length,
      staffProvisioned,
    },
  };
}
