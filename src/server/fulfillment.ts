import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema as s, type DB } from "@/db";
import { canTransition, deriveOrderStatus, type ItemStatus } from "@/lib/domain/escrow";
import { PAYOUT_HOLD_HOURS } from "@/lib/config";
import { orderEvent } from "./audit";

export class FulfillmentError extends Error {}

const LABEL: Record<ItemStatus, string> = {
  PENDING: "pending",
  ACCEPTED: "accepted by the seller",
  OUT_FOR_DELIVERY: "out for delivery",
  DELIVERED: "delivered",
  CANCELLED: "cancelled",
  REFUNDED: "refunded",
};

/**
 * Moves an order item forward. DELIVERED requires a photo (server-enforced) and, when an OTP
 * is given, it must match. When every item of a seller in the order is delivered, that seller's
 * payout gets a release time PAYOUT_HOLD_HOURS from now.
 */
export function updateItemStatus(
  opts: { itemId: string; sellerId: string; to: ItemStatus; actorId: string; photoUrl?: string | null; otp?: string | null; now?: Date },
  database: DB = db,
) {
  const now = opts.now ?? new Date();
  return database.transaction((tx) => {
    const item = tx.select().from(s.orderItems).where(and(eq(s.orderItems.id, opts.itemId), eq(s.orderItems.sellerId, opts.sellerId))).get();
    if (!item) throw new FulfillmentError("Order item not found");
    const order = tx.select().from(s.orders).where(eq(s.orders.id, item.orderId)).get()!;
    if (order.status === "PENDING_PAYMENT") throw new FulfillmentError("This order has not been paid yet");
    if (!canTransition(item.status, opts.to)) throw new FulfillmentError(`Cannot move from ${item.status} to ${opts.to}`);

    const patch: Partial<typeof s.orderItems.$inferInsert> = { status: opts.to };
    if (opts.to === "DELIVERED") {
      if (!opts.photoUrl) throw new FulfillmentError("A delivery photo is required to mark as delivered");
      if (opts.otp && item.deliveryOtp && opts.otp.trim() !== item.deliveryOtp) throw new FulfillmentError("The recipient OTP does not match");
      patch.deliveryPhotoUrl = opts.photoUrl;
      patch.deliveredAt = now;
    }
    tx.update(s.orderItems).set(patch).where(eq(s.orderItems.id, item.id)).run();
    orderEvent(order.id, `ITEM_${opts.to}`, `${item.title} was ${LABEL[opts.to]}${opts.to === "DELIVERED" && opts.otp ? " (OTP verified)" : ""}`, opts.actorId, tx);

    const items = tx.select().from(s.orderItems).where(eq(s.orderItems.orderId, order.id)).all();
    const status = deriveOrderStatus(order.status, items.map((i) => i.status)) as typeof order.status;
    if (status !== order.status) {
      tx.update(s.orders).set({ status }).where(eq(s.orders.id, order.id)).run();
      if (status === "DELIVERED") orderEvent(order.id, "DELIVERED", "All gifts in this order were delivered", opts.actorId, tx);
    }

    if (opts.to === "DELIVERED") {
      const sellerItems = items.filter((i) => i.sellerId === opts.sellerId && i.status !== "CANCELLED" && i.status !== "REFUNDED");
      if (sellerItems.every((i) => i.status === "DELIVERED")) {
        tx.update(s.payouts)
          .set({ releaseAfter: new Date(now.getTime() + PAYOUT_HOLD_HOURS * 3600_000) })
          .where(and(eq(s.payouts.orderId, order.id), eq(s.payouts.sellerId, opts.sellerId), eq(s.payouts.status, "HELD")))
          .run();
      }
    }
    return { orderId: order.id, orderStatus: status };
  });
}
