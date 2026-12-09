import type { OrderStatus, OrderType } from "@/types/domain";

export interface TrackingStep {
  key: OrderStatus;
  label: string;
  description: string;
  state: "completed" | "current" | "upcoming";
}

const ORDERED_FLOW: readonly OrderStatus[] = [
  "pending",
  "accepted",
  "preparing",
  "ready",
  "served",
  "completed",
];

export function getOrderProgressSteps(
  orderType: OrderType,
  currentStatus: OrderStatus
): TrackingStep[] {
  const readyLabel =
    orderType === "dine_in"
      ? "Ready at Kitchen Pass"
      : orderType === "takeaway"
      ? "Ready for Pickup"
      : "Packed & Ready for Dispatch";

  const servedLabel =
    orderType === "dine_in"
      ? "Served to Table"
      : orderType === "takeaway"
      ? "Handed Over"
      : "Out for Delivery";

  const metadata: Record<OrderStatus, { label: string; description: string }> = {
    pending: {
      label: "Order Placed",
      description: "Received by Urban Zaika Café; awaiting confirmation.",
    },
    accepted: {
      label: "Order Accepted",
      description: "Confirmed and sent to our kitchen queue.",
    },
    preparing: {
      label: "Preparing Fresh",
      description: "Our chefs are cooking and customising your dishes.",
    },
    ready: {
      label: readyLabel,
      description: "Freshly plated and quality-checked.",
    },
    served: {
      label: servedLabel,
      description: "On its way to you — enjoy your meal!",
    },
    completed: {
      label: "Completed",
      description: "Order fulfilled. Thank you for dining with us!",
    },
    cancelled: {
      label: "Cancelled",
      description: "This order was cancelled.",
    },
  };

  if (currentStatus === "cancelled") {
    return [
      {
        key: "pending",
        ...metadata.pending,
        state: "completed",
      },
      {
        key: "cancelled",
        ...metadata.cancelled,
        state: "current",
      },
    ];
  }

  const activeIdx = ORDERED_FLOW.indexOf(currentStatus);

  return ORDERED_FLOW.map((statusKey, idx) => {
    let state: TrackingStep["state"] = "upcoming";
    if (idx < activeIdx || currentStatus === "completed") {
      state = "completed";
    } else if (idx === activeIdx) {
      state = "current";
    }

    return {
      key: statusKey,
      label: metadata[statusKey].label,
      description: metadata[statusKey].description,
      state,
    };
  });
}
