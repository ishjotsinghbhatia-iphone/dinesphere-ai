import { apiError, apiOk } from "@/lib/utils";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { isServiceRoleConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createReviewSchema } from "@/lib/validators/operations";

export async function POST(request: Request) {
  const tenant = await getActiveTenant();
  if (!tenant.connected || !isServiceRoleConfigured()) {
    return apiError("DATABASE_NOT_CONFIGURED", "Supabase PostgreSQL is not connected yet.", 503);
  }

  const body = await request.json().catch(() => null);
  const parsed = createReviewSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("VALIDATION_ERROR", "Please provide a rating (1–5) and brief comment.", 400, parsed.error.flatten());
  }

  const actor = await resolveActor(tenant.restaurant.id);
  const admin = createSupabaseAdminClient();

  const { data: order } = await admin
    .from("orders")
    .select("id, customer_id, guest_session_hash, table_session_id, customer_name, status")
    .eq("restaurant_id", tenant.restaurant.id)
    .eq("id", parsed.data.order_id)
    .maybeSingle();

  if (!order) return apiError("ORDER_NOT_FOUND", "Order not found.", 404);

  const ownsOrder =
    (Boolean(actor.customerId) && order.customer_id === actor.customerId) ||
    (Boolean(actor.guestSessionHash) && order.guest_session_hash === actor.guestSessionHash) ||
    (Boolean(actor.tableSessionId) && order.table_session_id === actor.tableSessionId);

  if (!ownsOrder) {
    return apiError("FORBIDDEN", "You can only review orders you placed.", 403);
  }

  const { data: created, error } = await admin
    .from("reviews")
    .insert({
      restaurant_id: tenant.restaurant.id,
      order_id: order.id,
      customer_id: actor.customerId,
      menu_item_id: parsed.data.menu_item_id ?? null,
      reviewer_name: actor.fullName ?? String(order.customer_name),
      rating: parsed.data.rating,
      food_rating: parsed.data.food_rating ?? parsed.data.rating,
      service_rating: parsed.data.service_rating ?? parsed.data.rating,
      comment: parsed.data.comment,
      is_published: true,
      is_demo: false,
    })
    .select("*")
    .single();

  if (error) return apiError("REVIEW_FAILED", error.message, 500);
  return apiOk(created, undefined, 201);
}
