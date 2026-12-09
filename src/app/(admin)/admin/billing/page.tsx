import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { hasPermission, isStaffRole } from "@/lib/auth/rbac";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import {
  BillingManager,
  type AdminInvoiceRow,
} from "@/components/admin/billing-manager";

export default async function AdminBillingPage() {
  const tenant = await getActiveTenant();
  if (!tenant.connected) {
    return <DatabaseSetupNotice section="Billing & GST Invoices" />;
  }

  const [actor, supabase] = await Promise.all([
    resolveActor(tenant.restaurant.id),
    createSupabaseServerClient(),
  ]);
  const role = isStaffRole(actor.role) ? actor.role : "owner";

  const { data } = await supabase
    .from("invoices")
    .select(
      `
      id, order_id, invoice_number, issued_at, customer_snapshot,
      subtotal, cgst_amount, sgst_amount, grand_total,
      payment_method_summary, payment_status, is_demo,
      orders ( order_number, order_type )
    `
    )
    .eq("restaurant_id", tenant.restaurant.id)
    .order("issued_at", { ascending: false })
    .limit(150);

  const rows: AdminInvoiceRow[] = (data ?? []).map((row) => {
    const cust = row.customer_snapshot as { name?: string } | null;
    const ord = Array.isArray(row.orders) ? row.orders[0] : row.orders;
    return {
      id: String(row.id),
      order_id: String(row.order_id),
      invoice_number: String(row.invoice_number),
      issued_at: String(row.issued_at),
      customer_name: String(cust?.name ?? "Guest"),
      order_number: String(
        (ord as Record<string, unknown> | null)?.order_number ?? ""
      ),
      order_type: String(
        (ord as Record<string, unknown> | null)?.order_type ?? "dine_in"
      ),
      subtotal: Number(row.subtotal ?? 0),
      tax_total: Number(row.cgst_amount ?? 0) + Number(row.sgst_amount ?? 0),
      grand_total: Number(row.grand_total ?? 0),
      payment_method_summary: String(row.payment_method_summary ?? "Unpaid"),
      payment_status: String(row.payment_status ?? "unpaid"),
      is_demo: Boolean(row.is_demo),
    };
  });

  return (
    <BillingManager
      initialInvoices={rows}
      canRecordPayment={hasPermission(role, "payments:record")}
    />
  );
}
