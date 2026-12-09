import { NextRequest, NextResponse } from "next/server";
import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  buildTableQrUrl,
  generateTableQrPngDataUrl,
  generateTableQrSvg,
} from "@/lib/qr/generator";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireStaffPermission("tables:read");
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const format = request.nextUrl.searchParams.get("format");
  const origin = request.nextUrl.origin;

  const supabase = await createSupabaseServerClient();
  const { data: table, error } = await supabase
    .from("dining_tables")
    .select("id, table_number, label, zone, capacity, qr_token")
    .eq("restaurant_id", guard.tenant.restaurant.id)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return apiError("FETCH_FAILED", error.message, 500);
  }
  if (!table) {
    return apiError("NOT_FOUND", "Dining table not found.", 404);
  }

  const qrUrl = buildTableQrUrl(String(table.qr_token), origin);
  const svg = await generateTableQrSvg(qrUrl);

  if (format === "svg") {
    return new NextResponse(svg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml",
        "Content-Disposition": `attachment; filename="urban-zaika-${table.table_number}-qr.svg"`,
      },
    });
  }

  const pngDataUrl = await generateTableQrPngDataUrl(qrUrl);

  return apiOk({
    table_id: table.id,
    table_number: table.table_number,
    label: table.label,
    zone: table.zone,
    restaurant_name: guard.tenant.restaurant.name,
    qr_url: qrUrl,
    svg,
    png_data_url: pngDataUrl,
  });
}
