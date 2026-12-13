import "server-only";
import { and, eq, inArray, isNotNull, lte } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { audit, orderEvent } from "./audit";

/** HELD payouts whose hold window has passed become READY. Safe to call often (cron or page load). */
export function releaseDuePayouts(now = new Date()) {
  const due = db
    .select()
    .from(s.payouts)
    .where(and(eq(s.payouts.status, "HELD"), isNotNull(s.payouts.releaseAfter), lte(s.payouts.releaseAfter, now)))
    .all();
  for (const p of due) {
    db.transaction((tx) => {
      const res = tx.update(s.payouts).set({ status: "READY" }).where(and(eq(s.payouts.id, p.id), eq(s.payouts.status, "HELD"))).run();
      if (res.changes) orderEvent(p.orderId, "PAYOUT_READY", "Seller payout released from escrow and ready to be paid", null, tx);
    });
  }
  return due.length;
}

export class PayoutError extends Error {}

export function markPayoutPaid(payoutId: string, reference: string, actorId: string) {
  return db.transaction((tx) => {
    const p = tx.select().from(s.payouts).where(eq(s.payouts.id, payoutId)).get();
    if (!p) throw new PayoutError("Payout not found");
    if (p.status !== "READY") throw new PayoutError(`Only READY payouts can be paid (this one is ${p.status})`);
    const seller = tx.select({ verified: s.sellerProfiles.payoutVerifiedAt }).from(s.sellerProfiles).where(eq(s.sellerProfiles.id, p.sellerId)).get();
    if (!seller?.verified) throw new PayoutError("The seller's payout details changed and must be verified by an admin first");
    tx.update(s.payouts).set({ status: "PAID", paidAt: new Date(), paidReference: reference }).where(eq(s.payouts.id, payoutId)).run();
    audit(actorId, "PAYOUT_PAID", "payout", payoutId, { reference }, tx);
    orderEvent(p.orderId, "PAYOUT_PAID", "Seller has been paid", actorId, tx);
  });
}

/** Support: put payouts of an order on hold (dispute) or release them. */
export function setPayoutHold(orderId: string, hold: boolean, actorId: string, sellerId?: string) {
  return db.transaction((tx) => {
    const where = [eq(s.payouts.orderId, orderId)];
    if (sellerId) where.push(eq(s.payouts.sellerId, sellerId));
    if (hold) {
      tx.update(s.payouts).set({ status: "ON_HOLD" }).where(and(...where, inArray(s.payouts.status, ["HELD", "READY"]))).run();
      orderEvent(orderId, "PAYOUT_ON_HOLD", "Support put the seller payout on hold", actorId, tx);
    } else {
      // Release from hold. The money only becomes releasable if this seller's items were delivered;
      // otherwise it goes back to plain escrow and the delivery step schedules the release.
      const held = tx.select().from(s.payouts).where(and(...where, eq(s.payouts.status, "ON_HOLD"))).all();
      const items = tx.select().from(s.orderItems).where(eq(s.orderItems.orderId, orderId)).all();
      for (const p of held) {
        const live = items.filter((i) => i.sellerId === p.sellerId && i.status !== "CANCELLED" && i.status !== "REFUNDED");
        const delivered = live.length > 0 && live.every((i) => i.status === "DELIVERED");
        tx.update(s.payouts).set({ status: "HELD", releaseAfter: delivered ? new Date() : null }).where(eq(s.payouts.id, p.id)).run();
      }
      orderEvent(orderId, "PAYOUT_RELEASED", "Support removed the hold on the seller payout", actorId, tx);
    }
    audit(actorId, hold ? "PAYOUT_HOLD" : "PAYOUT_RELEASE", "order", orderId, { sellerId }, tx);
  });
}
