import "server-only";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { providerById } from "./payments";
import { audit, orderEvent } from "./audit";
import { formatMoney, isCurrency } from "@/lib/money";
import { payoutAmounts } from "@/lib/domain/escrow";
import { COMMISSION_BPS } from "@/lib/config";

export class RefundError extends Error {}

/** Splits an NPR amount across payouts in proportion to their gross, never more than each gross. */
export function allocateReduction(payouts: { id: string; grossNpr: number }[], totalNpr: number): Map<string, number> {
  const out = new Map<string, number>();
  const sum = payouts.reduce((n, p) => n + p.grossNpr, 0);
  if (!sum || totalNpr <= 0) return out;
  let left = Math.min(totalNpr, sum);
  payouts.forEach((p, i) => {
    const share = i === payouts.length - 1 ? left : Math.min(p.grossNpr, Math.round((totalNpr * p.grossNpr) / sum));
    const take = Math.min(share, left, p.grossNpr);
    out.set(p.id, take);
    left -= take;
  });
  return out;
}

/**
 * Refunds a captured payment through its original provider.
 * The amount is reserved on the payment row before the provider is called, so a double click or a
 * second support agent can't refund twice. If the provider fails the reservation is undone.
 *
 * Full refund: items REFUNDED, unpaid payouts CANCELLED, order REFUNDED.
 * Partial refund: order PARTIALLY_REFUNDED and unpaid seller payouts are reduced
 * (gross minus the refund in NPR, commission recomputed on the remainder).
 * Duplicate payment: only that payment is refunded; the order is untouched.
 */
export async function refundOrder(opts: { orderId: string; paymentId?: string; amount?: number; reason: string; actorId: string }) {
  const order = db.select().from(s.orders).where(eq(s.orders.id, opts.orderId)).get();
  if (!order) throw new RefundError("Order not found");
  const captured = and(eq(s.payments.orderId, order.id), inArray(s.payments.status, ["CAPTURED", "PARTIALLY_REFUNDED"]));
  const payment = opts.paymentId
    ? db.select().from(s.payments).where(and(captured, eq(s.payments.id, opts.paymentId))).get()
    : db.select().from(s.payments).where(and(captured, eq(s.payments.isDuplicate, false))).orderBy(desc(s.payments.createdAt)).get();
  if (!payment) throw new RefundError("No captured payment to refund");
  const remaining = payment.amount - payment.refundedAmount;
  const amount = opts.amount ?? remaining;
  if (!Number.isInteger(amount) || amount <= 0) throw new RefundError("Refund amount must be positive");
  if (amount > remaining) throw new RefundError("Refund is more than the amount left on this payment");
  const full = amount === remaining;
  if (!payment.isDuplicate && full) {
    const paid = db.select({ id: s.payouts.id }).from(s.payouts).where(and(eq(s.payouts.orderId, order.id), eq(s.payouts.status, "PAID"))).get();
    if (paid) throw new RefundError("A seller has already been paid for this order. Refund partially or recover the payout first.");
  }

  // Reserve atomically: only succeeds if the amount is still available.
  const reserved = db
    .update(s.payments)
    .set({ refundedAmount: sql`${s.payments.refundedAmount} + ${amount}` })
    .where(and(eq(s.payments.id, payment.id), sql`${s.payments.amount} - ${s.payments.refundedAmount} >= ${amount}`, inArray(s.payments.status, ["CAPTURED", "PARTIALLY_REFUNDED"])))
    .run();
  if (!reserved.changes) throw new RefundError("This refund was already issued or is in progress. Reload the page.");

  let refundRef: string;
  try {
    refundRef = await providerById(payment.provider).refund(payment, amount);
  } catch (e) {
    db.update(s.payments).set({ refundedAmount: sql`${s.payments.refundedAmount} - ${amount}` }).where(eq(s.payments.id, payment.id)).run();
    throw e;
  }

  const label = isCurrency(payment.currency) ? formatMoney(amount, payment.currency) : `${amount} ${payment.currency}`;
  db.transaction((tx) => {
    tx.update(s.payments).set({ status: full ? "REFUNDED" : "PARTIALLY_REFUNDED" }).where(eq(s.payments.id, payment.id)).run();
    if (payment.isDuplicate) {
      orderEvent(order.id, "REFUND", `Duplicate payment refunded (${label})`, opts.actorId, tx);
    } else if (full) {
      tx.update(s.orderItems).set({ status: "REFUNDED" }).where(eq(s.orderItems.orderId, order.id)).run();
      tx.update(s.payouts).set({ status: "CANCELLED" }).where(and(eq(s.payouts.orderId, order.id), ne(s.payouts.status, "PAID"))).run();
      tx.update(s.orders).set({ status: "REFUNDED" }).where(eq(s.orders.id, order.id)).run();
      orderEvent(order.id, "REFUND", `Full refund of ${label}: ${opts.reason}`, opts.actorId, tx);
    } else {
      const refundNpr = Math.round(amount * order.fxRate);
      const open = tx.select().from(s.payouts).where(and(eq(s.payouts.orderId, order.id), inArray(s.payouts.status, ["HELD", "READY", "ON_HOLD"]))).all();
      const cuts = allocateReduction(open, refundNpr);
      for (const p of open) {
        const gross = p.grossNpr - (cuts.get(p.id) ?? 0);
        tx.update(s.payouts).set(payoutAmounts(gross, COMMISSION_BPS)).where(eq(s.payouts.id, p.id)).run();
      }
      const covered = [...cuts.values()].reduce((n, v) => n + v, 0);
      tx.update(s.orders).set({ status: "PARTIALLY_REFUNDED" }).where(eq(s.orders.id, order.id)).run();
      orderEvent(
        order.id,
        "REFUND",
        `Partial refund of ${label}: ${opts.reason}. Seller payouts reduced by ${formatMoney(covered, "NPR")}${covered < refundNpr ? `; ${formatMoney(refundNpr - covered, "NPR")} must be recovered from already-paid sellers` : ""}.`,
        opts.actorId,
        tx,
      );
    }
    audit(opts.actorId, "REFUND", "order", order.id, { paymentId: payment.id, amount, refundRef, reason: opts.reason }, tx);
  });
  return { refundRef, full, duplicate: payment.isDuplicate };
}
