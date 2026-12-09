import { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { isServiceRoleConfigured } from "@/lib/env";
import { loadRestaurantAnalyticsFromDb } from "@/lib/analytics/loader";

export async function GET(request: NextRequest) {
  const guard = await requireStaffPermission("analytics:full");
  if (!guard.ok) return guard.response;

  if (!isServiceRoleConfigured()) {
    return apiError("SERVICE_ROLE_MISSING", "Server service-role key is required.", 503);
  }

  const demoParam = request.nextUrl.searchParams.get("demo");
  const demoFilter =
    demoParam === "live" || demoParam === "demo" ? demoParam : "all";

  const report = await loadRestaurantAnalyticsFromDb(
    guard.tenant.restaurant.id,
    demoFilter
  );

  return apiOk(report, { demoFilter });
}
