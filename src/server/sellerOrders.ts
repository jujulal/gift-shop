import "server-only";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";

export function sellerOrderItems(sellerId: string, opts: { open?: boolean } = {}) {
  const where = [eq(s.orderItems.sellerId, sellerId), ne(s.orders.status, "PENDING_PAYMENT")];
  if (opts.open) where.push(inArray(s.orderItems.status, ["PENDING", "ACCEPTED", "OUT_FOR_DELIVERY"]));
  return db
    .select({ item: s.orderItems, order: s.orders })
    .from(s.orderItems)
    .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
    .where(and(...where))
    .orderBy(s.orders.deliveryDate, desc(s.orders.createdAt))
    .limit(200)
    .all();
}

export function sellerStats(sellerId: string) {
  const row = db
    .select({
      open: sql<number>`sum(case when ${s.orderItems.status} in ('PENDING','ACCEPTED','OUT_FOR_DELIVERY') then 1 else 0 end)`,
      delivered: sql<number>`sum(case when ${s.orderItems.status} = 'DELIVERED' then 1 else 0 end)`,
    })
    .from(s.orderItems)
    .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
    .where(and(eq(s.orderItems.sellerId, sellerId), ne(s.orders.status, "PENDING_PAYMENT")))
    .get();
  const pay = db
    .select({
      held: sql<number>`coalesce(sum(case when ${s.payouts.status} in ('HELD','ON_HOLD') then ${s.payouts.netNpr} end),0)`,
      ready: sql<number>`coalesce(sum(case when ${s.payouts.status} = 'READY' then ${s.payouts.netNpr} end),0)`,
      paid: sql<number>`coalesce(sum(case when ${s.payouts.status} = 'PAID' then ${s.payouts.netNpr} end),0)`,
    })
    .from(s.payouts)
    .where(eq(s.payouts.sellerId, sellerId))
    .get();
  return { open: row?.open ?? 0, delivered: row?.delivered ?? 0, ...pay! };
}

export function sellerPayouts(sellerId: string) {
  return db
    .select({ payout: s.payouts, orderNumber: s.orders.number })
    .from(s.payouts)
    .innerJoin(s.orders, eq(s.orders.id, s.payouts.orderId))
    .where(eq(s.payouts.sellerId, sellerId))
    .orderBy(desc(s.payouts.createdAt))
    .all();
}
