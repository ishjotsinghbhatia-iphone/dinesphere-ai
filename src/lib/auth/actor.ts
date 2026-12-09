import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { isStaffRole } from "@/lib/auth/rbac";
import {
  GUEST_SESSION_COOKIE,
  TABLE_SESSION_COOKIE,
  hashToken,
  verifySessionToken,
} from "@/lib/auth/session-tokens";
import type { AuthenticatedActor } from "@/types/domain";

/**
 * Resolves the current actor (Owner / Manager / Cashier / Kitchen / Customer / Guest)
 * for the active restaurant using Supabase Auth + signed HttpOnly session cookies.
 */
export async function resolveActor(
  restaurantId: string | null
): Promise<AuthenticatedActor> {
  const cookieStore = await cookies();
  const guestRaw = cookieStore.get(GUEST_SESSION_COOKIE)?.value;
  const tableRaw = cookieStore.get(TABLE_SESSION_COOKIE)?.value;

  const guestPayload = verifySessionToken(guestRaw);
  const tablePayload = verifySessionToken(tableRaw);

  const baseActor: AuthenticatedActor = {
    role: "guest",
    authUserId: null,
    email: null,
    fullName: null,
    staffId: null,
    customerId: null,
    guestSessionHash: guestPayload ? hashToken(guestPayload.sub) : null,
    tableSessionId: tablePayload?.sub ?? null,
    tableId: tablePayload?.tableId ?? null,
    restaurantId,
  };

  if (!isSupabaseConfigured()) {
    return baseActor;
  }

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return baseActor;
    }

    if (restaurantId) {
      const { data: staff } = await supabase
        .from("staff_members")
        .select("id, full_name, email, role, is_active")
        .eq("restaurant_id", restaurantId)
        .eq("auth_user_id", user.id)
        .eq("is_active", true)
        .maybeSingle();

      if (staff && isStaffRole(staff.role)) {
        return {
          ...baseActor,
          role: staff.role,
          authUserId: user.id,
          email: staff.email,
          fullName: staff.full_name,
          staffId: staff.id,
        };
      }

      const { data: customer } = await supabase
        .from("customers")
        .select("id, full_name, email")
        .eq("restaurant_id", restaurantId)
        .eq("auth_user_id", user.id)
        .maybeSingle();

      return {
        ...baseActor,
        role: "customer",
        authUserId: user.id,
        email: customer?.email ?? user.email ?? null,
        fullName:
          customer?.full_name ??
          (typeof user.user_metadata?.full_name === "string"
            ? user.user_metadata.full_name
            : null),
        customerId: customer?.id ?? null,
      };
    }

    return {
      ...baseActor,
      role: "customer",
      authUserId: user.id,
      email: user.email ?? null,
      fullName:
        typeof user.user_metadata?.full_name === "string"
          ? user.user_metadata.full_name
          : null,
    };
  } catch {
    return baseActor;
  }
}
