import { cookies } from "next/headers";
import { apiOk } from "@/lib/utils";
import { getActiveTenant } from "@/lib/tenant/resolver";
import {
  GUEST_SESSION_COOKIE,
  buildSecureCookieOptions,
  generateOpaqueToken,
  signSessionPayload,
  verifySessionToken,
} from "@/lib/auth/session-tokens";

const GUEST_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export async function POST() {
  const tenant = await getActiveTenant();
  const cookieStore = await cookies();
  const existing = verifySessionToken(
    cookieStore.get(GUEST_SESSION_COOKIE)?.value
  );

  if (existing && existing.kind === "guest") {
    return apiOk({ active: true, reused: true });
  }

  const rawId = generateOpaqueToken(24);
  const signed = signSessionPayload(
    {
      sub: rawId,
      kind: "guest",
      restaurantId: tenant.restaurant.id,
    },
    GUEST_TTL_SECONDS
  );

  const response = apiOk({ active: true, reused: false }, undefined, 201);
  response.cookies.set(
    GUEST_SESSION_COOKIE,
    signed,
    buildSecureCookieOptions(GUEST_TTL_SECONDS)
  );
  return response;
}
