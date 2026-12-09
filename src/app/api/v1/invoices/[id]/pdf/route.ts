import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/utils";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { isServiceRoleConfigured } from "@/lib/env";
import { loadAuthorizedInvoice } from "@/lib/billing/invoice-loader";
import { generateInvoicePdfBytes } from "@/lib/pdf/invoice-pdf";

export async function GET(
  request: NextRequest,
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
      "You do not have permission to download this receipt.",
      403
    );
  }

  const pdfBytes = await generateInvoicePdfBytes(res.invoice);
  const inline = request.nextUrl.searchParams.get("inline") === "1";
  const safeFilename = res.invoice.invoice_number.replace(/[^A-Za-z0-9_-]/g, "");

  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${
        inline ? "inline" : "attachment"
      }; filename="${safeFilename}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
