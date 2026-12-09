import { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { isServiceRoleConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordPaymentSchema } from "@/lib/validators/billing";
import {
  computeInvoicePaymentSummary,
  resolveDefaultProviderForMethod,
  type PaymentLedgerEntry,
} from "@/lib/payments/providers";
import { paiseToRupees, rupeesToPaise } from "@/lib/billing/money";
import { writeAuditLog } from "@/lib/audit/logger";
import type { PaymentMethod } from "@/types/domain";

export async function GET(request: NextRequest) {
  const guard = await requireStaffPermission("billing:read_all");
  if (!guard.ok) return guard.response;

  if (!isServiceRoleConfigured()) {
    return apiError("SERVICE_ROLE_MISSING", "Server service-role key is required.", 503);
  }

  const demo = request.nextUrl.searchParams.get("demo") ?? "all";
  const admin = createSupabaseAdminClient();

  let query = admin
    .from("payments")
    .select(
      `
      id, order_id, invoice_id, provider, method, amount, status,
      provider_payment_id, paid_at, is_demo, created_at,
      orders ( order_number, customer_name, grand_total, order_type ),
      invoices ( invoice_number )
    `
    )
    .eq("restaurant_id", guard.tenant.restaurant.id)
    .order("created_at", { ascending: false })
    .limit(200);

  if (demo === "live") query = query.eq("is_demo", false);
  if (demo === "demo") query = query.eq("is_demo", true);

  const { data, error } = await query;
  if (error) {
    return apiError("FETCH_FAILED", error.message, 500);
  }

  const rows = data ?? [];
  let cashPaise = 0;
  let upiPaise = 0;
  let cardPaise = 0;
  let totalCollectedPaise = 0;

  for (const p of rows) {
    if (p.status !== "captured") continue;
    const amt = rupeesToPaise(Number(p.amount ?? 0));
    totalCollectedPaise += amt;
    if (p.method === "cash") cashPaise += amt;
    if (p.method === "upi") upiPaise += amt;
    if (p.method === "card") cardPaise += amt;
  }

  return apiOk(rows, {
    total: rows.length,
    summary: {
      totalCollected: paiseToRupees(totalCollectedPaise),
      cashTotal: paiseToRupees(cashPaise),
      upiTotal: paiseToRupees(upiPaise),
      cardTotal: paiseToRupees(cardPaise),
    },
  });
}

export async function POST(request: Request) {
  const guard = await requireStaffPermission("payments:record");
  if (!guard.ok) return guard.response;

  if (!isServiceRoleConfigured()) {
    return apiError("SERVICE_ROLE_MISSING", "Server service-role key is required.", 503);
  }

  const body = await request.json().catch(() => null);
  const parsed = recordPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Invalid payment details.",
      400,
      parsed.error.flatten()
    );
  }

  const restaurantId = guard.tenant.restaurant.id;
  const admin = createSupabaseAdminClient();

  const [{ data: order }, { data: invoice }, { data: existingPayments }] =
    await Promise.all([
      admin
        .from("orders")
        .select("id, order_number, grand_total, status, payment_status, is_demo")
        .eq("restaurant_id", restaurantId)
        .eq("id", parsed.data.order_id)
        .maybeSingle(),
      admin
        .from("invoices")
        .select("id, invoice_number")
        .eq("restaurant_id", restaurantId)
        .eq("order_id", parsed.data.order_id)
        .maybeSingle(),
      admin
        .from("payments")
        .select("method, amount, status")
        .eq("restaurant_id", restaurantId)
        .eq("order_id", parsed.data.order_id),
    ]);

  if (!order) {
    return apiError("ORDER_NOT_FOUND", "Order not found.", 404);
  }
  if (order.status === "cancelled") {
    return apiError("ORDER_CANCELLED", "Cannot record payment on a cancelled order.", 400);
  }

  const priorEntries: PaymentLedgerEntry[] = (existingPayments ?? []).map((p) => ({
    method: p.method as PaymentMethod,
    amount: Number(p.amount),
    status: p.status as PaymentLedgerEntry["status"],
  }));

  const currentSummary = computeInvoicePaymentSummary(
    Number(order.grand_total),
    priorEntries
  );

  if (rupeesToPaise(parsed.data.amount) > rupeesToPaise(currentSummary.balanceDue)) {
    return apiError(
      "OVERPAYMENT_REJECTED",
      `Amount ₹${parsed.data.amount.toFixed(2)} exceeds remaining balance due (₹${currentSummary.balanceDue.toFixed(2)}).`,
      400
    );
  }

  const provider =
    parsed.data.provider ?? resolveDefaultProviderForMethod(parsed.data.method);
  const nowIso = new Date().toISOString();

  const { data: insertedPayment, error: insErr } = await admin
    .from("payments")
    .insert({
      restaurant_id: restaurantId,
      order_id: order.id,
      invoice_id: invoice?.id ?? null,
      provider,
      method: parsed.data.method,
      amount: parsed.data.amount,
      status: "captured",
      provider_payment_id: parsed.data.provider_payment_id || null,
      metadata: parsed.data.notes ? { notes: parsed.data.notes } : {},
      recorded_by_staff_id: guard.actor.staffId,
      paid_at: nowIso,
      is_demo: Boolean(order.is_demo),
    })
    .select("*")
    .single();

  if (insErr || !insertedPayment) {
    return apiError("PAYMENT_RECORD_FAILED", insErr?.message ?? "Failed to record payment.", 500);
  }

  const updatedSummary = computeInvoicePaymentSummary(Number(order.grand_total), [
    ...priorEntries,
    {
      method: parsed.data.method,
      amount: parsed.data.amount,
      status: "captured",
    },
  ]);

  await Promise.all([
    admin
      .from("orders")
      .update({ payment_status: updatedSummary.paymentStatus })
      .eq("id", order.id),
    invoice
      ? admin
          .from("invoices")
          .update({
            payment_status: updatedSummary.paymentStatus,
            payment_method_summary: updatedSummary.methodSummary,
          })
          .eq("id", invoice.id)
      : Promise.resolve(),
  ]);

  await writeAuditLog({
    restaurantId,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "payment.recorded",
    entityType: "payments",
    entityId: String(insertedPayment.id),
    afterState: {
      order_number: order.order_number,
      method: parsed.data.method,
      provider,
      amount: parsed.data.amount,
      payment_status: updatedSummary.paymentStatus,
    },
  });

  return apiOk(
    {
      payment: insertedPayment,
      summary: updatedSummary,
    },
    undefined,
    201
  );
}
