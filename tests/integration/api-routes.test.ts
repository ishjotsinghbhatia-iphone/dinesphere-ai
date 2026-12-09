import crypto from "crypto";
import { describe, it, expect, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { GET as getHealth } from "@/app/api/v1/health/route";
import { GET as getRestaurant } from "@/app/api/v1/restaurant/route";
import { GET as getMenu } from "@/app/api/v1/menu/route";
import { POST as postWebhook } from "@/app/api/v1/payments/webhook/[provider]/route";

describe("API Route Handler Integration Tests", () => {
  const originalWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

  afterEach(() => {
    if (originalWebhookSecret === undefined) {
      delete process.env.RAZORPAY_WEBHOOK_SECRET;
    } else {
      process.env.RAZORPAY_WEBHOOK_SECRET = originalWebhookSecret;
    }
  });

  it("GET /api/v1/health returns structured health & tenant envelope without exposing secrets", async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.error).toBeNull();
    expect(json.data.status).toBe("ok");
    expect(json.data.tenant.slug).toBe("urban-zaika-cafe");
    expect(json.data.tenant.currency).toBe("INR");
    expect(JSON.stringify(json)).not.toContain("service_role");
  });

  it("GET /api/v1/restaurant returns Urban Zaika Café configuration safely", async () => {
    const res = await getRestaurant();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.error).toBeNull();
    expect(json.data.restaurant.name).toBe("Urban Zaika Café");
    expect(json.data.settings.cgst_percent).toBe(2.5);
    expect(json.data.settings.sgst_percent).toBe(2.5);
  });

  it("GET /api/v1/menu rejects malformed query filters with 400 INVALID_QUERY", async () => {
    const req = new NextRequest(
      "http://localhost:3000/api/v1/menu?dietary=not_valid&maxPrice=-50"
    );
    const res = await getMenu(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.data).toBeNull();
    expect(json.error.code).toBe("INVALID_QUERY");
  });

  it("POST /api/v1/payments/webhook/[provider] enforces provider & HMAC-SHA256 signature verification", async () => {
    // 1. Unknown provider rejected with 400
    const badProviderRes = await postWebhook(
      new Request("http://localhost:3000/api/v1/payments/webhook/stripe", {
        method: "POST",
        body: "{}",
      }),
      { params: Promise.resolve({ provider: "stripe" }) }
    );
    expect(badProviderRes.status).toBe(400);

    // 2. Razorpay without secret returns 503 WEBHOOK_NOT_CONFIGURED
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    const unconfiguredRes = await postWebhook(
      new Request("http://localhost:3000/api/v1/payments/webhook/razorpay", {
        method: "POST",
        body: "{}",
      }),
      { params: Promise.resolve({ provider: "razorpay" }) }
    );
    expect(unconfiguredRes.status).toBe(503);

    // 3. Razorpay with secret rejects invalid signature (401)
    process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_integration_secret_test";
    const payload = JSON.stringify({ event: "payment.captured", amount: 24900 });

    const invalidSigRes = await postWebhook(
      new Request("http://localhost:3000/api/v1/payments/webhook/razorpay", {
        method: "POST",
        headers: { "x-razorpay-signature": "forged_sig" },
        body: payload,
      }),
      { params: Promise.resolve({ provider: "razorpay" }) }
    );
    expect(invalidSigRes.status).toBe(401);

    // 4. Razorpay with valid HMAC-SHA256 signature succeeds (200)
    const validSig = crypto
      .createHmac("sha256", "whsec_integration_secret_test")
      .update(payload)
      .digest("hex");

    const validRes = await postWebhook(
      new Request("http://localhost:3000/api/v1/payments/webhook/razorpay", {
        method: "POST",
        headers: { "x-razorpay-signature": validSig },
        body: payload,
      }),
      { params: Promise.resolve({ provider: "razorpay" }) }
    );
    expect(validRes.status).toBe(200);
    const validJson = await validRes.json();
    expect(validJson.data.verified).toBe(true);
  });
});
