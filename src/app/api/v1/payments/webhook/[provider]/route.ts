import { apiError, apiOk } from "@/lib/utils";
import { getServerEnv } from "@/lib/env";
import { razorpayAdapter } from "@/lib/payments/providers";

/**
 * Modular Webhook Receiver ready for future live Razorpay / UPI Gateway integrations.
 * Verifies HMAC-SHA256 webhook signatures strictly on the server before acknowledging.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider } = await context.params;
  if (provider !== "razorpay") {
    return apiError(
      "UNSUPPORTED_PROVIDER",
      `Webhook provider '${provider}' is not enabled.`,
      400
    );
  }

  const { razorpayWebhookSecret } = getServerEnv();
  if (!razorpayWebhookSecret) {
    return apiError(
      "WEBHOOK_NOT_CONFIGURED",
      "RAZORPAY_WEBHOOK_SECRET is not configured in this environment.",
      503
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature") ?? "";

  const verified = razorpayAdapter.verifyWebhookSignature(
    rawBody,
    signature,
    razorpayWebhookSecret
  );

  if (!verified) {
    return apiError("INVALID_SIGNATURE", "Webhook signature verification failed.", 401);
  }

  return apiOk({ received: true, provider: "razorpay", verified: true });
}
