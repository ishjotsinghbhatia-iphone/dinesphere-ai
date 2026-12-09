import crypto from "crypto";
import { describe, it, expect } from "vitest";
import { generateInvoicePdfBytes } from "@/lib/pdf/invoice-pdf";
import {
  computeInvoicePaymentSummary,
  razorpayAdapter,
} from "@/lib/payments/providers";
import {
  recordPaymentSchema,
  refundPaymentSchema,
} from "@/lib/validators/billing";

describe("Server-Side PDF GST Receipt Generator (pdf-lib)", () => {
  it("generates valid %PDF bytes with GST breakdown and safe Unicode sanitization", async () => {
    const bytes = await generateInvoicePdfBytes({
      invoice_number: "INV-UZC-2026-000301",
      order_number: "UZC-20261208-A1B2",
      issued_at: "2026-12-08T14:30:00.000Z",
      restaurant_snapshot: {
        name: "Urban Zaika Café",
        address: "42, 12th Main Road, Indiranagar, Bengaluru",
        gstin: "29AABCU9603R1ZM",
        fssai: "11226331000489",
        phone: "+91 98765 43210",
      },
      customer_snapshot: {
        name: "Aarav Sharma",
        phone: "+91 98450 12345",
        order_type: "dine_in",
        table_number: "T-04",
      },
      line_items_snapshot: [
        {
          item_name: "Peri Peri Paneer Wrap",
          variant_name: "Double Paneer Jumbo",
          quantity: 1,
          unit_price: 289,
          line_total: 289,
        },
        {
          item_name: "Classic Café Cold Coffee — ₹169",
          quantity: 2,
          unit_price: 169,
          line_total: 338,
        },
      ],
      subtotal: 627,
      discount_amount: 50,
      loyalty_discount_amount: 0,
      taxable_amount: 577,
      cgst_percent: 2.5,
      cgst_amount: 14.43,
      sgst_percent: 2.5,
      sgst_amount: 14.43,
      service_charge_amount: 0,
      delivery_fee_amount: 0,
      grand_total: 605.86,
      payment_method_summary: "UPI",
      payment_status: "paid",
      is_demo: true,
    });

    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBeGreaterThan(1500);
    const header = Buffer.from(bytes.slice(0, 5)).toString("ascii");
    expect(header).toBe("%PDF-");
  });
});

describe("Decimal-Safe Payment Settlement & Modular Webhook Verification", () => {
  it("tracks unpaid, partial, split (CASH + UPI), paid, and refunded invoice states accurately", () => {
    const unpaid = computeInvoicePaymentSummary(459.9, []);
    expect(unpaid.paymentStatus).toBe("unpaid");
    expect(unpaid.balanceDue).toBe(459.9);

    const partial = computeInvoicePaymentSummary(459.9, [
      { method: "cash", amount: 200, status: "captured" },
    ]);
    expect(partial.paymentStatus).toBe("partial");
    expect(partial.balanceDue).toBe(259.9);

    const splitPaid = computeInvoicePaymentSummary(459.9, [
      { method: "cash", amount: 200, status: "captured" },
      { method: "upi", amount: 259.9, status: "captured" },
    ]);
    expect(splitPaid.paymentStatus).toBe("paid");
    expect(splitPaid.balanceDue).toBe(0);
    expect(splitPaid.methodSummary).toBe("CASH + UPI");

    const refunded = computeInvoicePaymentSummary(459.9, [
      { method: "upi", amount: 459.9, status: "refunded" },
    ]);
    expect(refunded.paymentStatus).toBe("refunded");
    expect(refunded.refundedAmount).toBe(459.9);
  });

  it("verifies Razorpay HMAC-SHA256 webhook signatures and rejects forged payloads", () => {
    const secret = "whsec_test_urban_zaika_12345";
    const body = JSON.stringify({ event: "payment.captured", payload: { amount: 45990 } });
    const validSig = crypto
      .createHmac("sha256", secret)
      .update(body)
      .digest("hex");

    expect(razorpayAdapter.verifyWebhookSignature(body, validSig, secret)).toBe(true);
    expect(
      razorpayAdapter.verifyWebhookSignature(body + " ", validSig, secret)
    ).toBe(false);
    expect(
      razorpayAdapter.verifyWebhookSignature(body, "bad_signature", secret)
    ).toBe(false);
  });

  it("validates payment and refund schemas cleanly", () => {
    expect(
      recordPaymentSchema.safeParse({
        order_id: "00000000-0000-4000-8000-000000000001",
        method: "upi",
        amount: 349.5,
        provider_payment_id: "UTR1234567890",
      }).success
    ).toBe(true);

    expect(
      recordPaymentSchema.safeParse({
        order_id: "00000000-0000-4000-8000-000000000001",
        method: "cash",
        amount: -50,
      }).success
    ).toBe(false);

    expect(refundPaymentSchema.safeParse({ reason: "Customer cancelled duplicate charge" }).success).toBe(true);
  });
});
