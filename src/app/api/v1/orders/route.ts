import crypto from "crypto";
import { apiError, apiOk } from "@/lib/utils";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { isServiceRoleConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createOrderSchema } from "@/lib/validators/order";
import { loadAndCalculateOrderPricing } from "@/lib/orders/pricing-loader";
import {
  GUEST_SESSION_COOKIE,
  buildSecureCookieOptions,
  generateOpaqueToken,
  hashToken,
  signSessionPayload,
} from "@/lib/auth/session-tokens";

const GUEST_TTL_SECONDS = 60 * 60 * 24 * 7;

export async function GET() {
  const tenant = await getActiveTenant();
  if (!tenant.connected || !isServiceRoleConfigured()) {
    return apiError(
      "DATABASE_NOT_CONFIGURED",
      "Supabase PostgreSQL is not connected yet.",
      503
    );
  }

  const actor = await resolveActor(tenant.restaurant.id);
  const admin = createSupabaseAdminClient();

  // Enforce strict ownership: return only orders matching customer_id, signed guest cookie, or active table session
  const filters: string[] = [];
  if (actor.customerId) filters.push(`customer_id.eq.${actor.customerId}`);
  if (actor.guestSessionHash) {
    filters.push(`guest_session_hash.eq.${actor.guestSessionHash}`);
  }
  if (actor.tableSessionId) {
    filters.push(`table_session_id.eq.${actor.tableSessionId}`);
  }

  if (filters.length === 0) {
    return apiOk([], { total: 0 });
  }

  const { data: orders, error } = await admin
    .from("orders")
    .select(
      `
      id, order_number, order_type, status, customer_name, grand_total,
      payment_status, estimated_prep_minutes, placed_at, completed_at,
      dining_tables ( table_number, label ),
      order_items ( id, item_name, variant_name, quantity, unit_price, line_total ),
      invoices ( id, invoice_number )
    `
    )
    .eq("restaurant_id", tenant.restaurant.id)
    .or(filters.join(","))
    .order("placed_at", { ascending: false })
    .limit(50);

  if (error) {
    return apiError("FETCH_FAILED", error.message, 500);
  }

  return apiOk(orders ?? [], { total: (orders ?? []).length });
}

export async function POST(request: Request) {
  const tenant = await getActiveTenant();
  if (!tenant.connected || !isServiceRoleConfigured()) {
    return apiError(
      "DATABASE_NOT_CONFIGURED",
      "Supabase PostgreSQL and service-role keys are required to place orders.",
      503
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Please check your order details and try again.",
      400,
      parsed.error.flatten()
    );
  }

  const input = parsed.data;
  const restaurantId = tenant.restaurant.id;
  const settings = tenant.settings;

  // Enforce configured order types
  if (input.order_type === "dine_in" && !settings.dine_in_enabled) {
    return apiError("ORDER_TYPE_DISABLED", "Dine-in ordering is currently disabled.", 400);
  }
  if (input.order_type === "takeaway" && !settings.takeaway_enabled) {
    return apiError("ORDER_TYPE_DISABLED", "Takeaway ordering is currently disabled.", 400);
  }
  if (input.order_type === "delivery" && !settings.delivery_enabled) {
    return apiError("ORDER_TYPE_DISABLED", "Delivery ordering is currently disabled.", 400);
  }

  const admin = createSupabaseAdminClient();

  // 1. Idempotency check (prevents duplicate orders on double tap / flaky mobile network)
  const { data: existingOrder } = await admin
    .from("orders")
    .select("id, order_number, status, grand_total")
    .eq("restaurant_id", restaurantId)
    .eq("idempotency_key", input.idempotency_key)
    .maybeSingle();

  if (existingOrder) {
    return apiOk({ order: existingOrder, idempotent: true }, undefined, 200);
  }

  const actor = await resolveActor(restaurantId);

  // 2. Dine-in anti-tampering: table MUST come from verified HttpOnly QR table session cookie
  let verifiedTableId: string | null = null;
  let verifiedTableSessionId: string | null = null;

  if (input.order_type === "dine_in") {
    if (!actor.tableSessionId || !actor.tableId) {
      return apiError(
        "TABLE_SESSION_REQUIRED",
        "Please scan your table QR code to place a dine-in order, or switch to Takeaway / Delivery.",
        400
      );
    }

    const { data: sess } = await admin
      .from("table_sessions")
      .select("id, table_id, status")
      .eq("id", actor.tableSessionId)
      .eq("table_id", actor.tableId)
      .eq("restaurant_id", restaurantId)
      .eq("status", "active")
      .maybeSingle();

    if (!sess) {
      return apiError(
        "TABLE_SESSION_EXPIRED",
        "Your table session has closed. Please re-scan the QR code on your table.",
        400
      );
    }

    verifiedTableId = String(sess.table_id);
    verifiedTableSessionId = String(sess.id);
  }

  // 3. Ensure guest session cookie exists for non-authenticated guests
  let guestSessionHash = actor.guestSessionHash;
  let newGuestCookie: string | null = null;
  if (!actor.customerId && !guestSessionHash) {
    const rawGuest = generateOpaqueToken(24);
    guestSessionHash = hashToken(rawGuest);
    newGuestCookie = signSessionPayload(
      { sub: rawGuest, kind: "guest", restaurantId },
      GUEST_TTL_SECONDS
    );
  }

  // 4. Server-side authoritative pricing (NEVER trust client totals)
  let pricing;
  try {
    pricing = await loadAndCalculateOrderPricing({
      restaurantId,
      settings,
      orderType: input.order_type,
      items: input.items,
      couponCode: input.coupon_code,
      customerId: actor.customerId,
      redeemPoints: input.redeem_points,
    });
  } catch (err) {
    return apiError(
      "PRICING_VALIDATION_FAILED",
      err instanceof Error ? err.message : "Unable to price order items.",
      400
    );
  }

  const now = new Date();
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, "");
  const randSuffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  const orderNumber = `${settings.invoice_prefix}-${datePart}-${randSuffix}`;

  // 5. Insert Order
  const { data: order, error: orderErr } = await admin
    .from("orders")
    .insert({
      restaurant_id: restaurantId,
      order_number: orderNumber,
      order_type: input.order_type,
      status: "pending",
      customer_id: actor.customerId,
      guest_session_hash: guestSessionHash,
      customer_name: input.customer_name,
      customer_phone: input.customer_phone || null,
      table_id: verifiedTableId,
      table_session_id: verifiedTableSessionId,
      delivery_address:
        input.order_type === "delivery" ? input.delivery_address : null,
      subtotal: pricing.subtotal,
      discount_amount: pricing.discount_amount,
      loyalty_discount_amount: pricing.loyalty_discount_amount,
      loyalty_points_redeemed: pricing.loyalty_points_redeemed,
      loyalty_points_earned: pricing.loyalty_points_earned,
      coupon_id: pricing.coupon_id,
      coupon_code: pricing.coupon_code,
      taxable_amount: pricing.taxable_amount,
      cgst_amount: pricing.cgst_amount,
      sgst_amount: pricing.sgst_amount,
      service_charge_amount: pricing.service_charge_amount,
      delivery_fee_amount: pricing.delivery_fee_amount,
      grand_total: pricing.grand_total,
      payment_status: "unpaid",
      special_instructions: input.special_instructions || null,
      estimated_prep_minutes: pricing.estimated_prep_minutes,
      idempotency_key: input.idempotency_key,
      placed_at: now.toISOString(),
      is_demo: false, // Genuine customer order — protected from demo reset
    })
    .select("*")
    .single();

  if (orderErr || !order) {
    return apiError(
      "ORDER_CREATE_FAILED",
      orderErr?.message ?? "Failed to create order.",
      500
    );
  }

  // 6. Insert immutable Order Items + initial Status History
  await Promise.all([
    admin.from("order_items").insert(
      pricing.lines.map((l) => ({
        restaurant_id: restaurantId,
        order_id: order.id,
        menu_item_id: l.menu_item_id,
        item_name: l.item_name,
        variant_name: l.variant_name,
        addons_snapshot: l.addons_snapshot,
        customisation_notes: l.customisation_notes,
        quantity: l.quantity,
        unit_price: l.unit_price,
        line_total: l.line_total,
        kds_status: "queued",
        is_demo: false,
      }))
    ),
    admin.from("order_status_history").insert({
      restaurant_id: restaurantId,
      order_id: order.id,
      from_status: null,
      to_status: "pending",
      note: "Order placed by customer",
      is_demo: false,
    }),
  ]);

  // 7. Generate sequential Invoice snapshot
  const { data: invoiceNumberData } = await admin.rpc("next_invoice_number", {
    p_restaurant_id: restaurantId,
  });
  const invoiceNumber =
    typeof invoiceNumberData === "string"
      ? invoiceNumberData
      : `INV-${orderNumber}`;

  const { data: invoice } = await admin
    .from("invoices")
    .insert({
      restaurant_id: restaurantId,
      order_id: order.id,
      invoice_number: invoiceNumber,
      issued_at: now.toISOString(),
      restaurant_snapshot: {
        name: tenant.restaurant.name,
        logo_url: tenant.restaurant.logo_url,
        address: [
          tenant.restaurant.address_line1,
          tenant.restaurant.address_line2,
          tenant.restaurant.city,
          tenant.restaurant.state,
          tenant.restaurant.postal_code,
        ]
          .filter(Boolean)
          .join(", "),
        gstin: tenant.restaurant.gstin,
        fssai: tenant.restaurant.fssai_number,
        phone: tenant.restaurant.phone,
      },
      customer_snapshot: {
        name: input.customer_name,
        phone: input.customer_phone || null,
        order_type: input.order_type,
        delivery_address:
          input.order_type === "delivery" ? input.delivery_address : null,
      },
      line_items_snapshot: pricing.lines,
      subtotal: pricing.subtotal,
      discount_amount: pricing.discount_amount,
      loyalty_discount_amount: pricing.loyalty_discount_amount,
      taxable_amount: pricing.taxable_amount,
      cgst_percent: pricing.cgst_percent,
      cgst_amount: pricing.cgst_amount,
      sgst_percent: pricing.sgst_percent,
      sgst_amount: pricing.sgst_amount,
      service_charge_amount: pricing.service_charge_amount,
      delivery_fee_amount: pricing.delivery_fee_amount,
      grand_total: pricing.grand_total,
      payment_method_summary: "Unpaid",
      payment_status: "unpaid",
      is_demo: false,
    })
    .select("id, invoice_number")
    .maybeSingle();

  // 8. Record Coupon Redemption if used
  if (pricing.coupon_id && pricing.discount_amount > 0) {
    await admin.from("coupon_redemptions").insert({
      restaurant_id: restaurantId,
      coupon_id: pricing.coupon_id,
      order_id: order.id,
      customer_id: actor.customerId,
      discount_applied: pricing.discount_amount,
      is_demo: false,
    });
    const { data: cCurrent } = await admin
      .from("coupons")
      .select("times_used")
      .eq("id", pricing.coupon_id)
      .maybeSingle();
    if (cCurrent) {
      await admin
        .from("coupons")
        .update({ times_used: Number(cCurrent.times_used ?? 0) + 1 })
        .eq("id", pricing.coupon_id);
    }
  }

  // 9. Deduct redeemed Loyalty Points if applicable
  if (actor.customerId && pricing.loyalty_points_redeemed > 0) {
    const { data: acc } = await admin
      .from("loyalty_accounts")
      .select("id, points_balance, lifetime_redeemed")
      .eq("restaurant_id", restaurantId)
      .eq("customer_id", actor.customerId)
      .maybeSingle();

    if (acc && Number(acc.points_balance) >= pricing.loyalty_points_redeemed) {
      const nextBalance =
        Number(acc.points_balance) - pricing.loyalty_points_redeemed;
      await admin
        .from("loyalty_accounts")
        .update({
          points_balance: nextBalance,
          lifetime_redeemed:
            Number(acc.lifetime_redeemed ?? 0) + pricing.loyalty_points_redeemed,
        })
        .eq("id", acc.id);

      await admin.from("loyalty_transactions").insert({
        restaurant_id: restaurantId,
        loyalty_account_id: acc.id,
        order_id: order.id,
        type: "redeem",
        points: -pricing.loyalty_points_redeemed,
        balance_after: nextBalance,
        description: `Redeemed on order ${orderNumber}`,
        is_demo: false,
      });
    }
  }

  const response = apiOk(
    {
      order,
      invoice,
      idempotent: false,
    },
    undefined,
    201
  );

  if (newGuestCookie) {
    response.cookies.set(
      GUEST_SESSION_COOKIE,
      newGuestCookie,
      buildSecureCookieOptions(GUEST_TTL_SECONDS)
    );
  }

  return response;
}
