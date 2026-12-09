import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { isServiceRoleConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { refundPaymentSchema } from "@/lib/validators/billing";
import {
  computeInvoicePaymentSummary,
  type PaymentLedgerEntry,
} from "@/lib/payments/providers";
import { writeAuditLog } from "@/lib/audit/logger";
import type { PaymentMethod } from "@/types/domain";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireStaffPermission("payments:refund");
  if (!guard.ok) return guard.response;

  if (!isServiceRoleConfigured()) {
    return apiError("SERVICE_ROLE_MISSING", "Server service-role key is required.", 503);
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = refundPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Please provide a valid refund reason (min 3 characters).",
      400,
      parsed.error.flatten()
    );
  }

  const restaurantId = guard.tenant.restaurant.id;
  const admin = createSupabaseAdminClient();

  const { data: payment } = await admin
    .from("payments")
    .select("*")
    .eq("restaurant_id", restaurantId)
    .eq("id", id)
    .maybeSingle();

  if (!payment) {
    return apiError("PAYMENT_NOT_FOUND", "Payment record not found.", 404);
  }
  if (payment.status !== "captured") {
    return apiError(
      "REFUND_INVALID",
      `Only captured payments can be refunded (current status: ${payment.status}).`,
      400
    );
  }

  const { data: updatedPayment, error } = await admin
    .from("payments")
    .update({
      status: "refunded",
      metadata: {
        ...((payment.metadata as Record<string, unknown>) ?? {}),
        refund_reason: parsed.data.reason,
        refunded_at: new Date().toISOString(),
        refunded_by_staff_id: guard.actor.staffId,
      },
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return apiError("REFUND_FAILED", error.message, 500);
  }

  const [{ data: order }, { data: allPayments }] = await Promise.all([
    admin
      .from("orders")
      .select("id, grand_total")
      .eq("id", payment.order_id)
      .maybeSingle(),
    admin
      .from("payments")
      .select("method, amount, status")
      .eq("order_id", payment.order_id),
  ]);

  if (order) {
    const entries: PaymentLedgerEntry[] = (allPayments ?? []).map((p) => ({
      method: p.method as PaymentMethod,
      amount: Number(p.amount),
      status: p.status as PaymentLedgerEntry["status"],
    }));
    const summary = computeInvoicePaymentSummary(
      Number(order.grand_total),
      entries
    );

    await Promise.all([
      admin
        .from("orders")
        .update({ payment_status: summary.paymentStatus })
        .eq("id", order.id),
      payment.invoice_id
        ? admin
            .from("invoices")
            .update({
              payment_status: summary.paymentStatus,
              payment_method_summary: summary.methodSummary,
            })
            .eq("id", payment.invoice_id)
        : Promise.resolve(),
    ]);
  }

  await writeAuditLog({
    restaurantId,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "payment.refunded",
    entityType: "payments",
    entityId: id,
    beforeState: { status: "captured", amount: payment.amount },
    afterState: { status: "refunded", reason: parsed.data.reason },
  });

  return apiOk(updatedPayment);
}
