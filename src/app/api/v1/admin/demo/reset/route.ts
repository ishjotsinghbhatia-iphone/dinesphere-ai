import { apiError, apiOk } from "@/lib/utils";
import { requireStaffPermission } from "@/lib/auth/admin-guard";
import { isServiceRoleConfigured } from "@/lib/env";
import { seedDemoData } from "@/lib/demo/seed-service";
import { writeAuditLog } from "@/lib/audit/logger";

/**
 * Owner-only Safe Demo Data Reset:
 * Deletes ONLY synthetic (`is_demo = true`) rows and re-seeds Urban Zaika Café.
 * Genuine live transactions (`is_demo = false`) are NEVER deleted or overwritten.
 */
export async function POST() {
  const guard = await requireStaffPermission("demo:manage");
  if (!guard.ok) return guard.response;

  if (!isServiceRoleConfigured()) {
    return apiError("SERVICE_ROLE_MISSING", "Server service-role key is required.", 503);
  }

  try {
    const summary = await seedDemoData({ resetFirst: true });

    await writeAuditLog({
      restaurantId: guard.tenant.restaurant.id,
      actorStaffId: guard.actor.staffId,
      actorRole: guard.actor.role,
      action: "demo.reset_and_reseeded",
      entityType: "restaurants",
      entityId: guard.tenant.restaurant.id,
      afterState: summary.counts as Record<string, unknown>,
    });

    return apiOk({
      reset: true,
      liveTransactionsPreserved: true,
      summary,
    });
  } catch (err) {
    return apiError(
      "DEMO_RESET_FAILED",
      err instanceof Error ? err.message : "Failed to reset demo data.",
      500
    );
  }
}
