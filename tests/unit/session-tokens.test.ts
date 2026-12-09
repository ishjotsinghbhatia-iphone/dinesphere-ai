import { describe, it, expect } from "vitest";
import {
  generateOpaqueToken,
  hashToken,
  signSessionPayload,
  verifySessionToken,
} from "@/lib/auth/session-tokens";

describe("Signed Guest & Table Session Tokens", () => {
  it("signs and verifies a valid table session token", () => {
    const token = signSessionPayload(
      {
        sub: "sess-123",
        kind: "table",
        restaurantId: "rest-1",
        tableId: "table-4",
      },
      3600
    );

    const verified = verifySessionToken(token);
    expect(verified).not.toBeNull();
    expect(verified?.sub).toBe("sess-123");
    expect(verified?.kind).toBe("table");
    expect(verified?.tableId).toBe("table-4");
  });

  it("rejects tampered payloads (e.g., changing tableId)", () => {
    const token = signSessionPayload(
      {
        sub: "sess-123",
        kind: "table",
        restaurantId: "rest-1",
        tableId: "table-4",
      },
      3600
    );

    const [, signature] = token.split(".");
    const forgedPayload = Buffer.from(
      JSON.stringify({
        sub: "sess-123",
        kind: "table",
        restaurantId: "rest-1",
        tableId: "table-9",
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
      })
    ).toString("base64url");

    expect(verifySessionToken(`${forgedPayload}.${signature}`)).toBeNull();
  });

  it("rejects expired tokens", () => {
    const token = signSessionPayload(
      {
        sub: "sess-expired",
        kind: "guest",
        restaurantId: "rest-1",
      },
      -10
    );

    expect(verifySessionToken(token)).toBeNull();
  });

  it("generates unique opaque tokens and deterministic SHA-256 hashes", () => {
    const t1 = generateOpaqueToken();
    const t2 = generateOpaqueToken();
    expect(t1).not.toBe(t2);
    expect(hashToken(t1)).toBe(hashToken(t1));
    expect(hashToken(t1)).toHaveLength(64);
  });
});
