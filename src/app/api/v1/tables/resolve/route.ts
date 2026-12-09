import { apiError, apiOk } from "@/lib/utils";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { isServiceRoleConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { resolveTableQrSchema } from "@/lib/validators/admin";
import {
  TABLE_SESSION_COOKIE,
  buildSecureCookieOptions,
  generateOpaqueToken,
  hashToken,
  signSessionPayload,
} from "@/lib/auth/session-tokens";

const TABLE_SESSION_TTL = 60 * 60 * 6; // 6 hours

/**
 * Resolves an opaque table QR token, creates a secure `table_sessions` row,
 * and binds an HttpOnly HMAC-signed cookie so customers cannot switch table IDs
 * to access another table's active orders.
 */
export async function POST(request: Request) {
  const tenant = await getActiveTenant();
  if (!tenant.connected || !isServiceRoleConfigured()) {
    return apiError(
      "DATABASE_NOT_CONFIGURED",
      "Supabase PostgreSQL and service-role credentials are required to resolve table QR sessions.",
      503
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = resolveTableQrSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "INVALID_QR_TOKEN",
      "The scanned QR code is invalid or malformed.",
      400,
      parsed.error.flatten()
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: table, error: tableErr } = await admin
    .from("dining_tables")
    .select("id, table_number, label, zone, capacity, status")
    .eq("restaurant_id", tenant.restaurant.id)
    .eq("qr_token", parsed.data.qr_token)
    .neq("status", "inactive")
    .maybeSingle();

  if (tableErr || !table) {
    return apiError(
      "TABLE_NOT_FOUND",
      "This table QR code is no longer active. Please ask our staff for assistance.",
      404
    );
  }

  const rawSessionSecret = generateOpaqueToken(24);
  const sessionTokenHash = hashToken(rawSessionSecret);

  const { data: sessionRow, error: sessErr } = await admin
    .from("table_sessions")
    .insert({
      restaurant_id: tenant.restaurant.id,
      table_id: table.id,
      session_token_hash: sessionTokenHash,
      status: "active",
      guest_count: parsed.data.guest_count ?? 1,
      is_demo: false,
    })
    .select("id, table_id, status, opened_at")
    .single();

  if (sessErr || !sessionRow) {
    return apiError(
      "SESSION_CREATE_FAILED",
      sessErr?.message ?? "Failed to open dining table session.",
      500
    );
  }

  if (table.status === "available" || table.status === "reserved") {
    await admin
      .from("dining_tables")
      .update({ status: "occupied" })
      .eq("id", table.id);
  }

  const signedCookieValue = signSessionPayload(
    {
      sub: String(sessionRow.id),
      kind: "table",
      restaurantId: tenant.restaurant.id,
      tableId: String(table.id),
    },
    TABLE_SESSION_TTL
  );

  const response = apiOk({
    session_id: sessionRow.id,
    table: {
      id: table.id,
      table_number: table.table_number,
      label: table.label,
      zone: table.zone,
      capacity: table.capacity,
    },
    restaurant_name: tenant.restaurant.name,
  });

  response.cookies.set(
    TABLE_SESSION_COOKIE,
    signedCookieValue,
    buildSecureCookieOptions(TABLE_SESSION_TTL)
  );

  return response;
}
