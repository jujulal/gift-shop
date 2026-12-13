import { commissionOf } from "../money";

export type ItemStatus = "PENDING" | "ACCEPTED" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED" | "REFUNDED";

const NEXT: Record<ItemStatus, ItemStatus[]> = {
  PENDING: ["ACCEPTED", "CANCELLED"],
  ACCEPTED: ["OUT_FOR_DELIVERY", "CANCELLED"],
  OUT_FOR_DELIVERY: ["DELIVERED", "CANCELLED"],
  DELIVERED: ["REFUNDED"],
  CANCELLED: ["REFUNDED"],
  REFUNDED: [],
};

export function canTransition(from: ItemStatus, to: ItemStatus): boolean {
  return NEXT[from].includes(to);
}

/** Seller-facing next steps (refunds are support only). */
export function sellerNextStatuses(from: ItemStatus): ItemStatus[] {
  return NEXT[from].filter((s) => s !== "REFUNDED" && s !== "CANCELLED");
}

export function payoutAmounts(grossNpr: number, bps: number) {
  const commissionNpr = commissionOf(grossNpr, bps);
  return { grossNpr, commissionNpr, netNpr: grossNpr - commissionNpr };
}

export type PayoutStatus = "HELD" | "READY" | "ON_HOLD" | "PAID" | "CANCELLED";

/**
 * A HELD payout becomes READY once every item of that seller in the order is DELIVERED
 * and the hold window has passed. Support can put it ON_HOLD (dispute) or release early.
 */
export function shouldRelease(p: { status: PayoutStatus; releaseAfter: Date | null }, now = new Date()): boolean {
  return p.status === "HELD" && p.releaseAfter !== null && p.releaseAfter.getTime() <= now.getTime();
}

/** Order status derived from its items. */
export function deriveOrderStatus(
  current: string,
  items: ItemStatus[],
): "PAID" | "IN_PROGRESS" | "DELIVERED" | "CANCELLED" | "REFUNDED" | string {
  if (current === "PENDING_PAYMENT" || current === "COMPLETED") return current;
  const live = items.filter((s) => s !== "CANCELLED" && s !== "REFUNDED");
  if (items.length && items.every((s) => s === "REFUNDED")) return "REFUNDED";
  if (!live.length) return items.some((s) => s === "REFUNDED") ? "REFUNDED" : "CANCELLED";
  if (live.every((s) => s === "DELIVERED")) return "DELIVERED";
  if (live.every((s) => s === "PENDING")) return "PAID";
  return "IN_PROGRESS";
}
