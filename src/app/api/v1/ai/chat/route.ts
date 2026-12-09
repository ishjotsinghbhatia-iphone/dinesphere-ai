import { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/utils";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { isServiceRoleConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  fetchMenuItemsFromDb,
  fetchPublicOffersFromDb,
} from "@/lib/menu/repository";
import { aiChatRequestSchema } from "@/lib/validators/ai";
import { checkSlidingWindowRateLimit } from "@/lib/ai/rate-limit";
import {
  generateFoodAssistantReply,
  type ChatHistoryTurn,
  type CustomerAiContext,
} from "@/lib/ai/food-assistant";
import {
  GUEST_SESSION_COOKIE,
  buildSecureCookieOptions,
  generateOpaqueToken,
  hashToken,
  signSessionPayload,
} from "@/lib/auth/session-tokens";

const GUEST_TTL_SECONDS = 60 * 60 * 24 * 7;

export async function POST(request: NextRequest) {
  const tenant = await getActiveTenant();
  if (!tenant.settings.ai_assistant_enabled) {
    return apiError(
      "AI_DISABLED",
      "The AI food assistant is currently disabled in restaurant settings.",
      403
    );
  }

  if (!tenant.connected || !isServiceRoleConfigured()) {
    return apiError(
      "DATABASE_NOT_CONFIGURED",
      "Supabase PostgreSQL and service-role keys are required so the AI assistant can query live verified menu records.",
      503
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = aiChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Please enter a valid question for Zaika AI.",
      400,
      parsed.error.flatten()
    );
  }

  const restaurantId = tenant.restaurant.id;
  const actor = await resolveActor(restaurantId);

  // Rate limit by authenticated customer, guest session, or client IP
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const rateKey = `ai-chat:${restaurantId}:${
    actor.customerId ?? actor.guestSessionHash ?? ip
  }`;
  const rate = checkSlidingWindowRateLimit(rateKey, 25, 10 * 60 * 1000);
  if (!rate.allowed) {
    return apiError(
      "RATE_LIMITED",
      `Too many AI messages. Please wait ${rate.retryAfterSeconds}s before trying again.`,
      429
    );
  }

  // Ensure guest session cookie exists for temporary session history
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

  const admin = createSupabaseAdminClient();

  // 1. Load live PostgreSQL available menu items + public offers
  const [{ items: availableItems }, { offers: activeOffers }] = await Promise.all([
    fetchMenuItemsFromDb({ availableOnly: true, sort: "popular" }),
    fetchPublicOffersFromDb(),
  ]);

  // 2. Load customer preferences & previous orders if authenticated
  let customerContext: CustomerAiContext | undefined;
  if (actor.customerId) {
    const [{ data: profile }, { data: recentOrders }] = await Promise.all([
      admin
        .from("customers")
        .select("full_name, dietary_preferences, allergens, spice_preference")
        .eq("restaurant_id", restaurantId)
        .eq("id", actor.customerId)
        .maybeSingle(),
      admin
        .from("orders")
        .select("order_items ( item_name )")
        .eq("restaurant_id", restaurantId)
        .eq("customer_id", actor.customerId)
        .eq("status", "completed")
        .order("placed_at", { ascending: false })
        .limit(5),
    ]);

    const pastDishes = new Set<string>();
    for (const ord of recentOrders ?? []) {
      const items = (ord.order_items as Array<{ item_name: string }> | null) ?? [];
      for (const it of items) {
        if (it.item_name) pastDishes.add(it.item_name);
      }
    }

    customerContext = {
      full_name: profile?.full_name ?? actor.fullName,
      dietary_preferences: (profile?.dietary_preferences as string[]) ?? [],
      allergens: (profile?.allergens as string[]) ?? [],
      spice_preference: (profile?.spice_preference as string | null) ?? null,
      past_ordered_dish_names: Array.from(pastDishes).slice(0, 8),
    };
  }

  // 3. Resolve or create owned conversation
  let conversationId: string | null = parsed.data.conversation_id ?? null;
  let history: ChatHistoryTurn[] = [];

  if (conversationId) {
    const { data: conv } = await admin
      .from("ai_conversations")
      .select("id, customer_id, guest_session_hash")
      .eq("restaurant_id", restaurantId)
      .eq("id", conversationId)
      .maybeSingle();

    const ownsConv =
      conv &&
      ((actor.customerId && conv.customer_id === actor.customerId) ||
        (guestSessionHash && conv.guest_session_hash === guestSessionHash));

    if (!ownsConv) {
      conversationId = null;
    } else {
      const { data: priorMsgs } = await admin
        .from("ai_messages")
        .select("role, content")
        .eq("restaurant_id", restaurantId)
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true })
        .limit(12);

      history = (priorMsgs ?? []).map((m) => ({
        role: m.role as "user" | "assistant",
        content: String(m.content),
      }));
    }
  }

  if (!conversationId) {
    const { data: createdConv } = await admin
      .from("ai_conversations")
      .insert({
        restaurant_id: restaurantId,
        customer_id: actor.customerId,
        guest_session_hash: actor.customerId ? null : guestSessionHash,
        preferred_language:
          parsed.data.language_mode === "auto" ? "en" : parsed.data.language_mode,
        is_demo: false,
      })
      .select("id")
      .single();

    conversationId = createdConv ? String(createdConv.id) : null;
  }

  // 4. Generate grounded multilingual reply via Gemini (+ deterministic fallback)
  const reply = await generateFoodAssistantReply({
    message: parsed.data.message,
    languageMode: parsed.data.language_mode,
    restaurantName: tenant.restaurant.name,
    availableItems,
    activeOffers,
    history,
    customerContext,
    cartItemIds: parsed.data.cart_item_ids,
  });

  // 5. Persist turns in ai_messages
  if (conversationId) {
    await Promise.all([
      admin.from("ai_messages").insert([
        {
          restaurant_id: restaurantId,
          conversation_id: conversationId,
          role: "user",
          content: parsed.data.message,
          detected_language: reply.detected_language,
          is_demo: false,
        },
        {
          restaurant_id: restaurantId,
          conversation_id: conversationId,
          role: "assistant",
          content: reply.reply_text,
          detected_language: reply.detected_language,
          recommended_item_ids: reply.recommended_items.map((i) => i.item_id),
          structured_payload: {
            recommended_items: reply.recommended_items,
            suggested_combos: reply.suggested_combos,
            order_draft: reply.order_draft,
            allergen_warning: reply.allergen_warning,
            follow_up_prompts: reply.follow_up_prompts,
          },
          used_fallback: reply.used_fallback,
          latency_ms: reply.latency_ms,
          is_demo: false,
        },
      ]),
      admin
        .from("ai_conversations")
        .update({ preferred_language: reply.detected_language })
        .eq("id", conversationId),
    ]);
  }

  const response = apiOk(
    {
      conversation_id: conversationId,
      ...reply,
    },
    { remainingRequests: rate.remaining }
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
