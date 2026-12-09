import { NextResponse } from "next/server";
import { getActiveTenant, type ActiveTenant } from "@/lib/tenant/resolver";
import { resolveActor } from "@/lib/auth/actor";
import { hasAnyPermission, isStaffRole } from "@/lib/auth/rbac";
import { apiError } from "@/lib/utils";
import type {
  ApiEnvelope,
  AuthenticatedActor,
  Permission,
} from "@/types/domain";

export type AdminGuardResult =
  | {
      ok: true;
      tenant: ActiveTenant;
      actor: AuthenticatedActor;
    }
  | {
      ok: false;
      response: NextResponse<ApiEnvelope<null>>;
    };

/**
 * Verifies Supabase connectivity, authenticated staff identity, and required RBAC permission(s)
 * for all /api/v1/admin/* Route Handlers.
 */
export async function requireStaffPermission(
  required: Permission | Permission[]
): Promise<AdminGuardResult> {
  const tenant = await getActiveTenant();

  if (!tenant.connected) {
    return {
      ok: false,
      response: apiError(
        "DATABASE_NOT_CONFIGURED",
        "Supabase PostgreSQL is not connected yet. Configure .env.local and run migrations first.",
        503
      ),
    };
  }

  const actor = await resolveActor(tenant.restaurant.id);

  if (!actor.authUserId || !isStaffRole(actor.role)) {
    return {
      ok: false,
      response: apiError(
        "UNAUTHORIZED",
        "Staff authentication is required for this endpoint.",
        401
      ),
    };
  }

  const perms = Array.isArray(required) ? required : [required];
  if (!hasAnyPermission(actor.role, perms)) {
    return {
      ok: false,
      response: apiError(
        "FORBIDDEN",
        `Role '${actor.role}' does not have permission to perform this action.`,
        403
      ),
    };
  }

  return { ok: true, tenant, actor };
}
