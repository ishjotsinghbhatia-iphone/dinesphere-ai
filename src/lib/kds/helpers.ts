import { z } from "zod";
import type { KdsItemStatus, OrderStatus } from "@/types/domain";

export const updateKdsItemSchema = z.object({
  kds_status: z.enum(["queued", "preparing", "ready", "served"]),
});

export const customerCancelOrderSchema = z.object({
  reason: z.string().trim().max(200).optional(),
});

export type TicketUrgency = "normal" | "warning" | "overdue";

/**
 * Evaluates KDS ticket urgency based on elapsed time vs estimated prep time.
 * - overdue: elapsed >= estimatedPrepMinutes
 * - warning: elapsed >= 75% of estimatedPrepMinutes
 * - normal: otherwise
 */
export function getTicketUrgency(
  placedAtIso: string,
  estimatedPrepMinutes: number,
  nowMs = Date.now()
): { elapsedSeconds: number; elapsedLabel: string; urgency: TicketUrgency } {
  const placedMs = new Date(placedAtIso).getTime();
  const elapsedSeconds = Math.max(0, Math.floor((nowMs - placedMs) / 1000));
  const mins = Math.floor(elapsedSeconds / 60);
  const secs = elapsedSeconds % 60;
  const elapsedLabel = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  const slaSeconds = Math.max(60, estimatedPrepMinutes * 60);
  let urgency: TicketUrgency = "normal";
  if (elapsedSeconds >= slaSeconds) {
    urgency = "overdue";
  } else if (elapsedSeconds >= slaSeconds * 0.75) {
    urgency = "warning";
  }

  return { elapsedSeconds, elapsedLabel, urgency };
}

/**
 * Computes whether a parent order status should automatically advance when an item's KDS status changes.
 */
export function deriveParentOrderStatusFromItems(
  currentOrderStatus: OrderStatus,
  itemStatuses: KdsItemStatus[]
): OrderStatus | null {
  if (itemStatuses.length === 0) return null;

  if (
    currentOrderStatus === "accepted" &&
    itemStatuses.some((s) => s === "preparing" || s === "ready")
  ) {
    return "preparing";
  }

  if (
    (currentOrderStatus === "accepted" || currentOrderStatus === "preparing") &&
    itemStatuses.every((s) => s === "ready" || s === "served")
  ) {
    return "ready";
  }

  return null;
}

/**
 * Synthesizes a crisp two-tone kitchen pass bell chime using Web Audio API
 * (zero external audio asset dependency, works offline and on Vercel).
 */
export function playKitchenAlertChime(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [
      { freq: 880, start: 0, duration: 0.16 }, // A5
      { freq: 1174.66, start: 0.18, duration: 0.28 }, // D6
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.28, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        now + note.start + note.duration
      );

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.02);
    }

    setTimeout(() => {
      void ctx.close();
    }, 650);

    return true;
  } catch {
    return false;
  }
}
