import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createTableSchema } from "@/lib/validators/admin";
import { buildTableQrToken, buildTableQrUrl } from "@/lib/qr/generator";
import { writeAuditLog } from "@/lib/audit/logger";
import { paiseToRupees, rupeesToPaise } from "@/lib/billing/money";

export async function GET() {
  const guard = await requireStaffPermission("tables:read");
  if (!guard.ok) return guard.response;

  const supabase = await createSupabaseServerClient();
  const restaurantId = guard.tenant.restaurant.id;

  const [{ data: tables, error }, { data: activeOrders }] = await Promise.all([
    supabase
      .from("dining_tables")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("table_number", { ascending: true }),
    supabase
      .from("orders")
      .select("id, table_id, order_number, status, grand_total, payment_status, placed_at")
      .eq("restaurant_id", restaurantId)
      .not("table_id", "is", null)
      .in("status", ["pending", "accepted", "preparing", "ready", "served"]),
  ]);

  if (error) {
    return apiError("FETCH_FAILED", error.message, 500);
  }

  const ordersByTable = new Map<
    string,
    { count: number; totalPaise: number; orders: Record<string, unknown>[] }
  >();

  for (const ord of activeOrders ?? []) {
    const tid = String(ord.table_id);
    const entry = ordersByTable.get(tid) ?? {
      count: 0,
      totalPaise: 0,
      orders: [],
    };
    entry.count += 1;
    entry.totalPaise += rupeesToPaise(Number(ord.grand_total ?? 0));
    entry.orders.push(ord as Record<string, unknown>);
    ordersByTable.set(tid, entry);
  }

  const enriched = (tables ?? []).map((t) => {
    const stats = ordersByTable.get(String(t.id));
    return {
      ...t,
      qr_url: buildTableQrUrl(String(t.qr_token)),
      active_order_count: stats?.count ?? 0,
      active_order_total: paiseToRupees(stats?.totalPaise ?? 0),
      active_orders: stats?.orders ?? [],
    };
  });

  return apiOk(enriched, { total: enriched.length });
}

export async function POST(request: Request) {
  const guard = await requireStaffPermission("tables:manage");
  if (!guard.ok) return guard.response;

  const body = await request.json().catch(() => null);
  const parsed = createTableSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Invalid dining table payload.",
      400,
      parsed.error.flatten()
    );
  }

  const restaurantId = guard.tenant.restaurant.id;
  const qrToken = buildTableQrToken(parsed.data.table_number);
  const supabase = await createSupabaseServerClient();

  const { data: created, error } = await supabase
    .from("dining_tables")
    .insert({
      restaurant_id: restaurantId,
      table_number: parsed.data.table_number,
      label: parsed.data.label || `${parsed.data.zone} ${parsed.data.table_number}`,
      zone: parsed.data.zone,
      capacity: parsed.data.capacity,
      status: parsed.data.status,
      qr_token: qrToken,
      is_demo: false,
    })
    .select("*")
    .single();

  if (error) {
    const status = error.code === "23505" ? 409 : 500;
    return apiError("CREATE_FAILED", error.message, status);
  }

  await writeAuditLog({
    restaurantId,
    actorStaffId: guard.actor.staffId,
    actorRole: guard.actor.role,
    action: "table.created",
    entityType: "dining_tables",
    entityId: String(created.id),
    afterState: created as Record<string, unknown>,
  });

  return apiOk(
    { ...created, qr_url: buildTableQrUrl(String(created.qr_token)) },
    undefined,
    201
  );
}
