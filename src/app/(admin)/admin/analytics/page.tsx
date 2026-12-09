import { getActiveTenant } from "@/lib/tenant/resolver";
import { isServiceRoleConfigured } from "@/lib/env";
import { loadRestaurantAnalyticsFromDb } from "@/lib/analytics/loader";
import { buildDeterministicBusinessInsights } from "@/lib/ai/business-insights";
import { DatabaseSetupNotice } from "@/components/shared/db-setup-notice";
import { AnalyticsDashboard } from "@/components/admin/analytics-dashboard";

export default async function AdminAnalyticsPage() {
  const tenant = await getActiveTenant();
  if (!tenant.connected || !isServiceRoleConfigured()) {
    return <DatabaseSetupNotice section="Sales Analytics & AI Business Insights" />;
  }

  const report = await loadRestaurantAnalyticsFromDb(tenant.restaurant.id, "all");
  const initialInsights = buildDeterministicBusinessInsights(report);

  return (
    <AnalyticsDashboard
      initialReport={report}
      initialInsights={initialInsights}
    />
  );
}
