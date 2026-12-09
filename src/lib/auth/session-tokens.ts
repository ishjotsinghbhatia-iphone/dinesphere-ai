import crypto from "crypto";
import { getServerEnv } from "@/lib/env";

export const GUEST_SESSION_COOKIE = "ds_guest_session";
export const TABLE_SESSION_COOKIE = "ds_table_session";

export interface SignedTokenPayload {
  sub: string;
  kind: "guest" | "table";
  restaurantId: string;
  tableId?: string;
  iat: number;
  exp: number;
}

function getSecret(): string {
  return getServerEnv().sessionSigningSecret;
}

export function generateOpaqueToken(byteLength = 24): string {
  return crypto.randomBytes(byteLength).toString("base64url");
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function signSessionPayload(
  payload: Omit<SignedTokenPayload, "iat" | "exp">,
  ttlSeconds = 60 * 60 * 12
): string {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: SignedTokenPayload = {
    ...payload,
    iat: now,
    exp: now + ttlSeconds,
  };

  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString(
    "base64url"
  );
  const signature = crypto
    .createHmac("sha256", getSecret())
    .update(encoded)
    .digest("base64url");

  return `${encoded}.${signature}`;
}

export function verifySessionToken(
  token: string | undefined | null
): SignedTokenPayload | null {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSecret())
    .update(encoded)
    .digest("base64url");

  const providedBuf = Buffer.from(providedSig);
  const expectedBuf = Buffer.from(expectedSig);

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SignedTokenPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!parsed.exp || parsed.exp < now) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function buildSecureCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
