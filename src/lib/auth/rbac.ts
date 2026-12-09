import type {
  ActorRole,
  OrderStatus,
  Permission,
  StaffRole,
} from "@/types/domain";

export const STAFF_ROLES: readonly StaffRole[] = [
  "owner",
  "manager",
  "cashier",
  "kitchen",
] as const;

export const ROLE_LABELS: Record<ActorRole, string> = {
  owner: "Owner",
  manager: "Manager",
  cashier: "Cashier",
  kitchen: "Kitchen Staff",
  customer: "Customer",
  guest: "Guest",
};

const OWNER_PERMISSIONS: Permission[] = [
  "menu:read",
  "menu:write",
  "menu:toggle_availability",
  "categories:write",
  "orders:read_all",
  "orders:accept",
  "orders:prepare",
  "orders:serve",
  "orders:cancel",
  "kds:view",
  "kds:update",
  "tables:read",
  "tables:manage",
  "tables:bill_and_clear",
  "billing:read_all",
  "payments:record",
  "payments:refund",
  "customers:read",
  "customers:manage",
  "coupons:read",
  "coupons:write",
  "loyalty:read",
  "loyalty:adjust",
  "inventory:read",
  "inventory:write",
  "inventory:log_wastage",
  "reviews:moderate",
  "analytics:daily_summary",
  "analytics:full",
  "ai_insights:view",
  "staff:read",
  "staff:manage",
  "settings:manage",
  "audit_logs:read",
  "demo:manage",
];

const MANAGER_PERMISSIONS: Permission[] = OWNER_PERMISSIONS.filter(
  (p) => !["staff:manage", "settings:manage", "demo:manage"].includes(p)
);

const CASHIER_PERMISSIONS: Permission[] = [
  "menu:read",
  "orders:read_all",
  "orders:accept",
  "orders:serve",
  "kds:view",
  "tables:read",
  "tables:bill_and_clear",
  "billing:read_all",
  "payments:record",
  "customers:read",
  "coupons:read",
  "loyalty:read",
  "analytics:daily_summary",
];

const KITCHEN_PERMISSIONS: Permission[] = [
  "menu:read",
  "menu:toggle_availability",
  "orders:read_all",
  "orders:prepare",
  "kds:view",
  "kds:update",
  "tables:read",
  "inventory:read",
  "inventory:log_wastage",
];

const ROLE_PERMISSION_MAP: Record<ActorRole, ReadonlySet<Permission>> = {
  owner: new Set(OWNER_PERMISSIONS),
  manager: new Set(MANAGER_PERMISSIONS),
  cashier: new Set(CASHIER_PERMISSIONS),
  kitchen: new Set(KITCHEN_PERMISSIONS),
  customer: new Set<Permission>(["menu:read"]),
  guest: new Set<Permission>(["menu:read"]),
};

export function isStaffRole(role: string | null | undefined): role is StaffRole {
  return Boolean(role && (STAFF_ROLES as readonly string[]).includes(role));
}

export function hasPermission(role: ActorRole, permission: Permission): boolean {
  return ROLE_PERMISSION_MAP[role]?.has(permission) ?? false;
}

export function hasAnyPermission(
  role: ActorRole,
  permissions: Permission[]
): boolean {
  return permissions.some((p) => hasPermission(role, p));
}

/**
 * Valid finite state machine transitions for order lifecycle.
 */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ["accepted", "cancelled"],
  accepted: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["served", "completed"],
  served: ["completed"],
  completed: [],
  cancelled: [],
};

export function isValidOrderTransition(
  from: OrderStatus,
  to: OrderStatus
): boolean {
  return ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canRoleTransitionOrder(
  role: ActorRole,
  from: OrderStatus,
  to: OrderStatus
): boolean {
  if (!isValidOrderTransition(from, to)) return false;

  if (to === "cancelled") {
    if (role === "customer" && from === "pending") return true;
    return hasPermission(role, "orders:cancel");
  }

  if (to === "accepted") {
    return hasPermission(role, "orders:accept");
  }

  if (to === "preparing" || to === "ready") {
    return hasPermission(role, "orders:prepare");
  }

  if (to === "served" || to === "completed") {
    return hasPermission(role, "orders:serve");
  }

  return false;
}

export function getDefaultAdminRouteForRole(role: StaffRole): string {
  switch (role) {
    case "kitchen":
      return "/admin/kds";
    case "cashier":
      return "/admin/orders/live";
    case "manager":
    case "owner":
    default:
      return "/admin";
  }
}
