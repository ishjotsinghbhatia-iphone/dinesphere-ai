import { describe, it, expect } from "vitest";
import {
  deriveParentOrderStatusFromItems,
  getTicketUrgency,
  updateKdsItemSchema,
} from "@/lib/kds/helpers";
import { getOrderProgressSteps } from "@/lib/orders/tracking";

describe("Kitchen Display System (KDS) Helpers", () => {
  it("evaluates ticket SLA urgency accurately (normal, warning, overdue)", () => {
    const baseMs = new Date("2026-12-07T12:00:00.000Z").getTime();
    const placed = new Date(baseMs).toISOString();

    const normal = getTicketUrgency(placed, 20, baseMs + 5 * 60 * 1000);
    expect(normal.urgency).toBe("normal");
    expect(normal.elapsedLabel).toBe("05:00");

    const warning = getTicketUrgency(placed, 20, baseMs + 16 * 60 * 1000);
    expect(warning.urgency).toBe("warning");
    expect(warning.elapsedLabel).toBe("16:00");

    const overdue = getTicketUrgency(placed, 20, baseMs + 22 * 60 * 1000 + 5000);
    expect(overdue.urgency).toBe("overdue");
    expect(overdue.elapsedLabel).toBe("22:05");
  });

  it("auto-derives parent order status from individual KDS item states", () => {
    // First dish starts preparing on an accepted order -> order becomes preparing
    expect(
      deriveParentOrderStatusFromItems("accepted", ["preparing", "queued"])
    ).toBe("preparing");

    // Partial ready while preparing -> stays preparing (null)
    expect(
      deriveParentOrderStatusFromItems("preparing", ["ready", "preparing"])
    ).toBeNull();

    // All dishes ready -> order auto-bumps to ready
    expect(
      deriveParentOrderStatusFromItems("preparing", ["ready", "ready"])
    ).toBe("ready");
  });

  it("validates KDS item status updates with Zod", () => {
    expect(updateKdsItemSchema.safeParse({ kds_status: "preparing" }).success).toBe(true);
    expect(updateKdsItemSchema.safeParse({ kds_status: "invalid" }).success).toBe(false);
  });
});

describe("Customer Order Tracking Progress", () => {
  it("maps order-type specific labels and active step states", () => {
    const dineIn = getOrderProgressSteps("dine_in", "preparing");
    expect(dineIn).toHaveLength(6);
    expect(dineIn[0].state).toBe("completed");
    expect(dineIn[1].state).toBe("completed");
    expect(dineIn[2].state).toBe("current");
    expect(dineIn[3].state).toBe("upcoming");
    expect(dineIn[4].label).toContain("Table");

    const delivery = getOrderProgressSteps("delivery", "ready");
    expect(delivery[3].state).toBe("current");
    expect(delivery[4].label).toContain("Delivery");
  });

  it("renders a clean 2-step timeline when an order is cancelled", () => {
    const cancelled = getOrderProgressSteps("takeaway", "cancelled");
    expect(cancelled).toHaveLength(2);
    expect(cancelled[1].key).toBe("cancelled");
    expect(cancelled[1].state).toBe("current");
  });
});
