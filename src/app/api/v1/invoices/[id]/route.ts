import { apiError, apiOk } from "@/lib/utils";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { isServiceRoleConfigured } from "@/lib/env";
import { loadAuthorizedInvoice } from "@/lib/billing/invoice-loader";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const tenant = await getActiveTenant();
  if (!tenant.connected || !isServiceRoleConfigured()) {
    return apiError(
      "DATABASE_NOT_CONFIGURED",
      "Supabase PostgreSQL is not connected yet.",
      503
    );
  }

  const { id } = await context.params;
  const actor = await resolveActor(tenant.restaurant.id);
  const res = await loadAuthorizedInvoice(tenant.restaurant.id, id, actor);

  if (res.status === "not_found") {
    return apiError("INVOICE_NOT_FOUND", "Invoice not found.", 404);
  }
  if (res.status === "forbidden") {
    return apiError(
      "FORBIDDEN",
      "You do not have permission to view this invoice.",
      403
    );
  }

  return apiOk(res.invoice);
}
