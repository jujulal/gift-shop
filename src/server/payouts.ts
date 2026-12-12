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
      // Release: back to HELD with the release time now, so the next release run makes it READY.
      tx.update(s.payouts).set({ status: "HELD", releaseAfter: new Date() }).where(and(...where, eq(s.payouts.status, "ON_HOLD"))).run();
      orderEvent(orderId, "PAYOUT_RELEASED", "Support released the seller payout", actorId, tx);
    }
    audit(actorId, hold ? "PAYOUT_HOLD" : "PAYOUT_RELEASE", "order", orderId, { sellerId }, tx);
  });
}
