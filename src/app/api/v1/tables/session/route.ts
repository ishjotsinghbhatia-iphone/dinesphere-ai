import { cookies } from "next/headers";
import { apiOk } from "@/lib/utils";
import { getActiveTenant } from "@/lib/tenant/resolver";
import { isServiceRoleConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  TABLE_SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth/session-tokens";

export async function GET() {
  const cookieStore = await cookies();
  const payload = verifySessionToken(
    cookieStore.get(TABLE_SESSION_COOKIE)?.value
  );

  if (!payload || payload.kind !== "table" || !payload.tableId) {
    return apiOk({ active: false, table: null });
  }

  const tenant = await getActiveTenant();
  if (!tenant.connected || !isServiceRoleConfigured()) {
    return apiOk({ active: false, table: null });
  }

  const admin = createSupabaseAdminClient();
  const { data: session } = await admin
    .from("table_sessions")
    .select(
      "id, status, dining_tables ( id, table_number, label, zone, capacity )"
    )
    .eq("id", payload.sub)
    .eq("restaurant_id", tenant.restaurant.id)
    .in("status", ["active", "billed"])
    .maybeSingle();

  if (!session) {
    return apiOk({ active: false, table: null });
  }

  const table = Array.isArray(session.dining_tables)
    ? session.dining_tables[0]
    : session.dining_tables;

  return apiOk({
    active: true,
    session_id: session.id,
    session_status: session.status,
    table: table ?? null,
  });
}
