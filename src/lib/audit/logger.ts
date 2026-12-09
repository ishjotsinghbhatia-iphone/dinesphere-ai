import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isServiceRoleConfigured } from "@/lib/env";

export interface AuditLogInput {
  restaurantId: string;
  actorStaffId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

export async function writeAuditLog(input: AuditLogInput): Promise<void> {
  if (!isServiceRoleConfigured()) return;

  try {
    const admin = createSupabaseAdminClient();
    await admin.from("audit_logs").insert({
      restaurant_id: input.restaurantId,
      actor_staff_id: input.actorStaffId ?? null,
      actor_role: input.actorRole ?? null,
      action: input.action,
      entity_type: input.entityType,
      entity_id: input.entityId ?? null,
      before_state: input.beforeState ?? null,
      after_state: input.afterState ?? null,
      ip_address: input.ipAddress ?? null,
    });
  } catch {
    // Audit logging failures should never crash core order/billing operations.
  }
}
