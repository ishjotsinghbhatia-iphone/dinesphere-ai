import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { isServiceRoleConfigured } from "@/lib/env";
import { loadRestaurantAnalyticsFromDb } from "@/lib/analytics/loader";
import { generateAiBusinessInsights } from "@/lib/ai/business-insights";

export async function POST() {
  const guard = await requireStaffPermission("ai_insights:view");
  if (!guard.ok) return guard.response;

  if (!isServiceRoleConfigured()) {
    return apiError("SERVICE_ROLE_MISSING", "Server service-role key is required.", 503);
  }

  const report = await loadRestaurantAnalyticsFromDb(
    guard.tenant.restaurant.id,
    "all"
  );
  const insights = await generateAiBusinessInsights(
    guard.tenant.restaurant.name,
    report
  );

  return apiOk(insights);
}
