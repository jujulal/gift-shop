import "server-only";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { providerById } from "./payments";
import { audit, orderEvent } from "./audit";
import { formatMoney, isCurrency } from "@/lib/money";

export class RefundError extends Error {}

/**
 * Refunds a captured payment through its original provider.
 * Full refund: cancels open items, cancels unpaid payouts, order REFUNDED.
 * Partial refund: order PARTIALLY_REFUNDED and payouts go ON_HOLD for support to settle.
 */
export async function refundOrder(opts: { orderId: string; amount?: number; reason: string; actorId: string }) {
  const order = db.select().from(s.orders).where(eq(s.orders.id, opts.orderId)).get();
  if (!order) throw new RefundError("Order not found");
  const payment = db
    .select()
    .from(s.payments)
    .where(and(eq(s.payments.orderId, order.id), inArray(s.payments.status, ["CAPTURED", "PARTIALLY_REFUNDED"])))
    .orderBy(desc(s.payments.createdAt))
    .get();
  if (!payment) throw new RefundError("No captured payment to refund");
  const remaining = payment.amount - payment.refundedAmount;
  const amount = opts.amount ?? remaining;
  if (!Number.isInteger(amount) || amount <= 0) throw new RefundError("Refund amount must be positive");
  if (amount > remaining) throw new RefundError("Refund is more than the amount left on this payment");
  const payouts = db.select().from(s.payouts).where(eq(s.payouts.orderId, order.id)).all();
  if (payouts.some((p) => p.status === "PAID") && amount === remaining)
    throw new RefundError("A seller has already been paid for this order. Refund partially or recover the payout first.");

  const refundRef = await providerById(payment.provider).refund(payment, amount);
  const full = amount === remaining;
  const label = isCurrency(payment.currency) ? formatMoney(amount, payment.currency) : `${amount} ${payment.currency}`;

  db.transaction((tx) => {
    tx.update(s.payments)
      .set({ refundedAmount: payment.refundedAmount + amount, status: full ? "REFUNDED" : "PARTIALLY_REFUNDED" })
      .where(eq(s.payments.id, payment.id))
      .run();
    if (full) {
      tx.update(s.orderItems).set({ status: "REFUNDED" }).where(eq(s.orderItems.orderId, order.id)).run();
      tx.update(s.payouts).set({ status: "CANCELLED" }).where(and(eq(s.payouts.orderId, order.id), ne(s.payouts.status, "PAID"))).run();
      tx.update(s.orders).set({ status: "REFUNDED" }).where(eq(s.orders.id, order.id)).run();
    } else {
      tx.update(s.payouts).set({ status: "ON_HOLD" }).where(and(eq(s.payouts.orderId, order.id), inArray(s.payouts.status, ["HELD", "READY"]))).run();
      tx.update(s.orders).set({ status: "PARTIALLY_REFUNDED" }).where(eq(s.orders.id, order.id)).run();
    }
    orderEvent(order.id, "REFUND", `${full ? "Full" : "Partial"} refund of ${label}: ${opts.reason}`, opts.actorId, tx);
    audit(opts.actorId, "REFUND", "order", order.id, { amount, refundRef, reason: opts.reason }, tx);
  });
  return { refundRef, full };
}
