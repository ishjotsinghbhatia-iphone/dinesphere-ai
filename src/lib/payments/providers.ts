import crypto from "crypto";
import { paiseToRupees, rupeesToPaise } from "@/lib/billing/money";
import type {
  PaymentMethod,
  PaymentProvider,
  PaymentStatus,
} from "@/types/domain";

export interface PaymentLedgerEntry {
  method: PaymentMethod;
  amount: number;
  status: "pending" | "captured" | "failed" | "refunded";
}

export interface InvoicePaymentSummary {
  grandTotal: number;
  paidAmount: number;
  refundedAmount: number;
  balanceDue: number;
  paymentStatus: PaymentStatus;
  methodSummary: string;
}

/**
 * Decimal-safe paise computation of paid total, remaining balance, status, and method label
 * (supports Cash, UPI, Card, split settlements, partial payments, and refunds).
 */
export function computeInvoicePaymentSummary(
  grandTotalRupees: number,
  payments: PaymentLedgerEntry[]
): InvoicePaymentSummary {
  const grandPaise = rupeesToPaise(grandTotalRupees);

  let capturedPaise = 0;
  let refundedPaise = 0;
  const capturedMethods = new Set<string>();

  for (const p of payments) {
    const amt = rupeesToPaise(Number(p.amount ?? 0));
    if (p.status === "captured") {
      capturedPaise += amt;
      capturedMethods.add(p.method.toUpperCase());
    } else if (p.status === "refunded") {
      refundedPaise += amt;
    }
  }

  const balancePaise = Math.max(0, grandPaise - capturedPaise);

  let paymentStatus: PaymentStatus = "unpaid";
  if (capturedPaise >= grandPaise && grandPaise > 0) {
    paymentStatus = "paid";
  } else if (capturedPaise > 0) {
    paymentStatus = "partial";
  } else if (refundedPaise > 0) {
    paymentStatus = "refunded";
  }

  const methodSummary =
    capturedMethods.size > 0
      ? Array.from(capturedMethods).join(" + ")
      : paymentStatus === "refunded"
      ? "Refunded"
      : "Unpaid";

  return {
    grandTotal: paiseToRupees(grandPaise),
    paidAmount: paiseToRupees(capturedPaise),
    refundedAmount: paiseToRupees(refundedPaise),
    balanceDue: paiseToRupees(balancePaise),
    paymentStatus,
    methodSummary,
  };
}

export function resolveDefaultProviderForMethod(
  method: PaymentMethod
): PaymentProvider {
  switch (method) {
    case "cash":
      return "cash";
    case "upi":
      return "manual_upi";
    case "card":
      return "card_pos";
    case "netbanking":
      return "razorpay";
  }
}

export interface PaymentGatewayAdapter {
  readonly name: PaymentProvider;
  readonly isLiveReady: boolean;
  verifyWebhookSignature(
    rawBody: string,
    signature: string,
    secret: string
  ): boolean;
}

/**
 * Modular Razorpay adapter ready for live online UPI & Card payments
 * once RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET & RAZORPAY_WEBHOOK_SECRET are configured.
 */
export const razorpayAdapter: PaymentGatewayAdapter = {
  name: "razorpay",
  get isLiveReady() {
    return Boolean(
      process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
    );
  },
  verifyWebhookSignature(
    rawBody: string,
    signature: string,
    secret: string
  ): boolean {
    if (!rawBody || !signature || !secret) return false;
    const expected = crypto
      .createHmac("sha256", secret)
      .update(rawBody)
      .digest("hex");

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
  },
};

export function getPaymentProviderCatalog() {
  return [
    {
      provider: "cash" as PaymentProvider,
      label: "Cash Counter",
      mode: "active",
      description: "Instant cash settlement recorded by cashier/manager.",
    },
    {
      provider: "manual_upi" as PaymentProvider,
      label: "Manual UPI / QR (UTR)",
      mode: "active",
      description: "Record customer UPI transfers with UTR reference ID.",
    },
    {
      provider: "card_pos" as PaymentProvider,
      label: "Card POS Terminal",
      mode: "active",
      description: "Record swipe/tap card settlements from counter EDC terminal.",
    },
    {
      provider: "razorpay" as PaymentProvider,
      label: "Razorpay / Automated UPI",
      mode: razorpayAdapter.isLiveReady ? "configured" : "ready_for_keys",
      description:
        "Modular webhook-verified adapter ready for live online checkout.",
    },
  ];
}
