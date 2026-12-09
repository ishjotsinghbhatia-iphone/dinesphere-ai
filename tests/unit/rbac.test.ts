import { describe, it, expect } from "vitest";
import {
  canRoleTransitionOrder,
  getDefaultAdminRouteForRole,
  hasPermission,
  isStaffRole,
  isValidOrderTransition,
} from "@/lib/auth/rbac";

describe("RBAC Permission Matrix", () => {
  it("grants owner exclusive demo, staff management, and settings permissions", () => {
    expect(hasPermission("owner", "demo:manage")).toBe(true);
    expect(hasPermission("owner", "staff:manage")).toBe(true);
    expect(hasPermission("owner", "settings:manage")).toBe(true);

    expect(hasPermission("manager", "demo:manage")).toBe(false);
    expect(hasPermission("manager", "staff:manage")).toBe(false);
    expect(hasPermission("manager", "settings:manage")).toBe(false);
  });

  it("scopes kitchen staff strictly to KDS, availability toggles, and wastage", () => {
    expect(hasPermission("kitchen", "kds:view")).toBe(true);
    expect(hasPermission("kitchen", "kds:update")).toBe(true);
    expect(hasPermission("kitchen", "menu:toggle_availability")).toBe(true);
    expect(hasPermission("kitchen", "inventory:log_wastage")).toBe(true);

    expect(hasPermission("kitchen", "payments:record")).toBe(false);
    expect(hasPermission("kitchen", "menu:write")).toBe(false);
    expect(hasPermission("kitchen", "analytics:full")).toBe(false);
  });

  it("scopes cashier to order acceptance, serving, billing, and cash/UPI payments", () => {
    expect(hasPermission("cashier", "orders:accept")).toBe(true);
    expect(hasPermission("cashier", "tables:bill_and_clear")).toBe(true);
    expect(hasPermission("cashier", "payments:record")).toBe(true);

    expect(hasPermission("cashier", "payments:refund")).toBe(false);
    expect(hasPermission("cashier", "coupons:write")).toBe(false);
  });

  it("identifies staff roles and default landing routes accurately", () => {
    expect(isStaffRole("owner")).toBe(true);
    expect(isStaffRole("kitchen")).toBe(true);
    expect(isStaffRole("customer")).toBe(false);
    expect(isStaffRole("guest")).toBe(false);

    expect(getDefaultAdminRouteForRole("kitchen")).toBe("/admin/kds");
    expect(getDefaultAdminRouteForRole("cashier")).toBe("/admin/orders/live");
    expect(getDefaultAdminRouteForRole("owner")).toBe("/admin");
  });
});

describe("Order Lifecycle State Machine", () => {
  it("enforces valid forward transitions and blocks invalid jumps", () => {
    expect(isValidOrderTransition("pending", "accepted")).toBe(true);
    expect(isValidOrderTransition("accepted", "preparing")).toBe(true);
    expect(isValidOrderTransition("preparing", "ready")).toBe(true);
    expect(isValidOrderTransition("ready", "served")).toBe(true);
    expect(isValidOrderTransition("served", "completed")).toBe(true);

    expect(isValidOrderTransition("pending", "completed")).toBe(false);
    expect(isValidOrderTransition("completed", "cancelled")).toBe(false);
    expect(isValidOrderTransition("cancelled", "accepted")).toBe(false);
  });

  it("gates order transitions by role", () => {
    expect(canRoleTransitionOrder("kitchen", "accepted", "preparing")).toBe(true);
    expect(canRoleTransitionOrder("kitchen", "preparing", "ready")).toBe(true);
    expect(canRoleTransitionOrder("kitchen", "ready", "completed")).toBe(false);

    expect(canRoleTransitionOrder("cashier", "pending", "accepted")).toBe(true);
    expect(canRoleTransitionOrder("cashier", "served", "completed")).toBe(true);
    expect(canRoleTransitionOrder("cashier", "pending", "cancelled")).toBe(false);

    expect(canRoleTransitionOrder("customer", "pending", "cancelled")).toBe(true);
    expect(canRoleTransitionOrder("customer", "preparing", "cancelled")).toBe(false);
  });
});
