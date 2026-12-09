import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasPermission, isStaffRole } from "@/lib/auth/rbac";
import type { AuthenticatedActor } from "@/types/domain";
import type { InvoicePdfInput, InvoicePdfLineItem } from "@/lib/pdf/invoice-pdf";

export interface LoadedInvoiceRecord extends InvoicePdfInput {
  id: string;
  order_id: string;
  payments: Array<{
    id: string;
    provider: string;
    method: string;
    amount: number;
    status: string;
    provider_payment_id: string | null;
    paid_at: string | null;
  }>;
}

/**
 * Loads an invoice by invoice ID or order ID and strictly verifies caller access:
 * - Staff with `billing:read_all` (Owner / Manager / Cashier)
 * - Authenticated customer owning the order
 * - Signed guest session or active table session owning the order
 */
export async function loadAuthorizedInvoice(
  restaurantId: string,
  invoiceIdOrOrderId: string,
  actor: AuthenticatedActor
): Promise<
  | { status: "ok"; invoice: LoadedInvoiceRecord }
  | { status: "not_found" }
  | { status: "forbidden" }
> {
  const admin = createSupabaseAdminClient();

  const { data: invoiceRow } = await admin
    .from("invoices")
    .select(
      `
      *,
      orders!inner (
        id, order_number, customer_id, guest_session_hash, table_session_id,
        dining_tables ( table_number )
      )
    `
    )
    .eq("restaurant_id", restaurantId)
    .or(`id.eq.${invoiceIdOrOrderId},order_id.eq.${invoiceIdOrOrderId}`)
    .maybeSingle();

  if (!invoiceRow) {
    return { status: "not_found" };
  }

  const order = Array.isArray(invoiceRow.orders)
    ? invoiceRow.orders[0]
    : invoiceRow.orders;

  const isBillingStaff =
    isStaffRole(actor.role) && hasPermission(actor.role, "billing:read_all");
  const isOwnerCustomer =
    Boolean(actor.customerId) && order?.customer_id === actor.customerId;
  const isOwnerGuest =
    Boolean(actor.guestSessionHash) &&
    order?.guest_session_hash === actor.guestSessionHash;
  const isOwnerTable =
    Boolean(actor.tableSessionId) &&
    order?.table_session_id === actor.tableSessionId;

  if (!isBillingStaff && !isOwnerCustomer && !isOwnerGuest && !isOwnerTable) {
    return { status: "forbidden" };
  }

  const { data: payments } = await admin
    .from("payments")
    .select("id, provider, method, amount, status, provider_payment_id, paid_at")
    .eq("restaurant_id", restaurantId)
    .eq("order_id", invoiceRow.order_id)
    .order("created_at", { ascending: true });

  const tableObj = Array.isArray(order?.dining_tables)
    ? order.dining_tables[0]
    : order?.dining_tables;

  const customerSnap =
    (invoiceRow.customer_snapshot as Record<string, unknown> | null) ?? {};

  return {
    status: "ok",
    invoice: {
      id: String(invoiceRow.id),
      order_id: String(invoiceRow.order_id),
      invoice_number: String(invoiceRow.invoice_number),
      order_number: order?.order_number ? String(order.order_number) : null,
      issued_at: String(invoiceRow.issued_at),
      restaurant_snapshot:
        (invoiceRow.restaurant_snapshot as InvoicePdfInput["restaurant_snapshot"]) ??
        {},
      customer_snapshot: {
        name: String(customerSnap.name ?? "Guest"),
        phone: (customerSnap.phone as string | null) ?? null,
        order_type: String(customerSnap.order_type ?? "dine_in"),
        table_number: tableObj?.table_number
          ? String(tableObj.table_number)
          : null,
      },
      line_items_snapshot:
        (invoiceRow.line_items_snapshot as InvoicePdfLineItem[]) ?? [],
      subtotal: Number(invoiceRow.subtotal ?? 0),
      discount_amount: Number(invoiceRow.discount_amount ?? 0),
      loyalty_discount_amount: Number(invoiceRow.loyalty_discount_amount ?? 0),
      taxable_amount: Number(invoiceRow.taxable_amount ?? 0),
      cgst_percent: Number(invoiceRow.cgst_percent ?? 0),
      cgst_amount: Number(invoiceRow.cgst_amount ?? 0),
      sgst_percent: Number(invoiceRow.sgst_percent ?? 0),
      sgst_amount: Number(invoiceRow.sgst_amount ?? 0),
      service_charge_amount: Number(invoiceRow.service_charge_amount ?? 0),
      delivery_fee_amount: Number(invoiceRow.delivery_fee_amount ?? 0),
      grand_total: Number(invoiceRow.grand_total ?? 0),
      payment_method_summary: String(
        invoiceRow.payment_method_summary ?? "Unpaid"
      ),
      payment_status: String(invoiceRow.payment_status ?? "unpaid"),
      is_demo: Boolean(invoiceRow.is_demo),
      payments: (payments ?? []).map((p) => ({
        id: String(p.id),
        provider: String(p.provider),
        method: String(p.method),
        amount: Number(p.amount),
        status: String(p.status),
        provider_payment_id: (p.provider_payment_id as string | null) ?? null,
        paid_at: (p.paid_at as string | null) ?? null,
      })),
    },
  };
}
