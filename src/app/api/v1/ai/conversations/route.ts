import { apiError, apiOk } from "@/lib/utils";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { isServiceRoleConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const tenant = await getActiveTenant();
  if (!tenant.connected || !isServiceRoleConfigured()) {
    return apiError(
      "DATABASE_NOT_CONFIGURED",
      "Supabase PostgreSQL is not connected yet.",
      503
    );
  }

  const restaurantId = tenant.restaurant.id;
  const actor = await resolveActor(restaurantId);

  if (!actor.customerId && !actor.guestSessionHash) {
    return apiOk({ conversation: null, messages: [] });
  }

  const admin = createSupabaseAdminClient();
  let convQuery = admin
    .from("ai_conversations")
    .select("id, preferred_language, updated_at")
    .eq("restaurant_id", restaurantId)
    .order("updated_at", { ascending: false })
    .limit(1);

  if (actor.customerId) {
    convQuery = convQuery.eq("customer_id", actor.customerId);
  } else if (actor.guestSessionHash) {
    convQuery = convQuery.eq("guest_session_hash", actor.guestSessionHash);
  }

  const { data: convList } = await convQuery;
  const conversation = convList?.[0] ?? null;

  if (!conversation) {
    return apiOk({ conversation: null, messages: [] });
  }

  const { data: messages } = await admin
    .from("ai_messages")
    .select(
      "id, role, content, detected_language, structured_payload, used_fallback, created_at"
    )
    .eq("restaurant_id", restaurantId)
    .eq("conversation_id", conversation.id)
    .order("created_at", { ascending: true })
    .limit(40);

  return apiOk({
    conversation,
    messages: messages ?? [],
  });
}
