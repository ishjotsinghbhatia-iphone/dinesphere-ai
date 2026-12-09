import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { hasPermission, isStaffRole } from "@/lib/auth/rbac";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { paiseToRupees, rupeesToPaise } from "@/lib/billing/money";
import { getPaymentProviderCatalog } from "@/lib/payments/providers";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import {
  PaymentsManager,
  type AdminPaymentRow,
} from "@/components/admin/payments-manager";

export default async function AdminPaymentsPage() {
  const tenant = await getActiveTenant();
  if (!tenant.connected) {
    return <DatabaseSetupNotice section="Payment Management" />;
  }

  const [actor, supabase] = await Promise.all([
    resolveActor(tenant.restaurant.id),
    createSupabaseServerClient(),
  ]);
  const role = isStaffRole(actor.role) ? actor.role : "owner";

  const { data } = await supabase
    .from("payments")
    .select(
      `
      id, provider, method, amount, status, provider_payment_id, paid_at, is_demo,
      orders ( order_number, customer_name ),
      invoices ( invoice_number )
    `
    )
    .eq("restaurant_id", tenant.restaurant.id)
    .order("created_at", { ascending: false })
    .limit(150);

  let totalPaise = 0;
  let upiPaise = 0;
  let cashPaise = 0;
  let cardPaise = 0;

  const rows: AdminPaymentRow[] = (data ?? []).map((row) => {
    const ord = Array.isArray(row.orders) ? row.orders[0] : row.orders;
    const inv = Array.isArray(row.invoices) ? row.invoices[0] : row.invoices;
    const amt = Number(row.amount ?? 0);

    if (row.status === "captured") {
      const p = rupeesToPaise(amt);
      totalPaise += p;
      if (row.method === "upi") upiPaise += p;
      if (row.method === "cash") cashPaise += p;
      if (row.method === "card") cardPaise += p;
    }

    return {
      id: String(row.id),
      order_number: String(
        (ord as Record<string, unknown> | null)?.order_number ?? "—"
      ),
      invoice_number:
        ((inv as Record<string, unknown> | null)?.invoice_number as
          | string
          | null) ?? null,
      customer_name: String(
        (ord as Record<string, unknown> | null)?.customer_name ?? "Guest"
      ),
      provider: String(row.provider),
      method: String(row.method),
      amount: amt,
      status: String(row.status),
      provider_payment_id: (row.provider_payment_id as string | null) ?? null,
      paid_at: (row.paid_at as string | null) ?? null,
      is_demo: Boolean(row.is_demo),
    };
  });

  return (
    <PaymentsManager
      initialPayments={rows}
      summary={{
        totalCollected: paiseToRupees(totalPaise),
        upiTotal: paiseToRupees(upiPaise),
        cashTotal: paiseToRupees(cashPaise),
        cardTotal: paiseToRupees(cardPaise),
      }}
      providers={getPaymentProviderCatalog()}
      canRefund={hasPermission(role, "payments:refund")}
    />
  );
}
