import { apiError, apiOk } from "@/lib/utils";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { isServiceRoleConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const tenant = await getActiveTenant();
  if (!tenant.connected || !isServiceRoleConfigured()) {
    return apiError(
      "DATABASE_NOT_CONFIGURED",
      "Supabase PostgreSQL is not connected yet.",
      503
    );
  }

  const { id } = await context.params;
  const restaurantId = tenant.restaurant.id;
  const actor = await resolveActor(restaurantId);
  const admin = createSupabaseAdminClient();

  const { data: conv } = await admin
    .from("ai_conversations")
    .select("id, customer_id, guest_session_hash")
    .eq("restaurant_id", restaurantId)
    .eq("id", id)
    .maybeSingle();

  if (!conv) {
    return apiError("NOT_FOUND", "Conversation not found.", 404);
  }

  const isOwner =
    (Boolean(actor.customerId) && conv.customer_id === actor.customerId) ||
    (Boolean(actor.guestSessionHash) &&
      conv.guest_session_hash === actor.guestSessionHash);

  if (!isOwner) {
    return apiError("FORBIDDEN", "Cannot delete another user's conversation.", 403);
  }

  await admin.from("ai_conversations").delete().eq("id", id);
  return apiOk({ deleted: true, id });
}
