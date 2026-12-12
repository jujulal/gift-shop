"use server";

import { z } from "zod";
import { and, avg, count, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { COMPLAINT_SLA_DAYS } from "@/lib/config";
import { fieldErrors } from "@/lib/validation";
import { orderEvent } from "@/server/audit";
import type { FormState } from "./auth";

const reviewSchema = z.object({
  orderId: z.string().min(1),
  kind: z.enum(["PRODUCT", "SELLER"]),
  targetId: z.string().min(1),
  rating: z.coerce.number().int().min(1, "Pick a rating").max(5),
  comment: z.string().trim().max(1000).default(""),
});

/** Reviews are allowed only for the buyer's own orders, after the item was delivered. One per target per order. */
export async function submitReview(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = reviewSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const v = parsed.data;
  const order = db.select().from(s.orders).where(and(eq(s.orders.id, v.orderId), eq(s.orders.buyerId, user.id))).get();
  if (!order) return { errors: { _: "Order not found" } };
  const items = db.select().from(s.orderItems).where(and(eq(s.orderItems.orderId, order.id), eq(s.orderItems.status, "DELIVERED"))).all();
  const item = v.kind === "PRODUCT" ? items.find((i) => i.productId === v.targetId) : items.find((i) => i.sellerId === v.targetId);
  if (!item) return { errors: { _: "You can review once the gift has been delivered" } };
  const existing = db
    .select({ id: s.reviews.id })
    .from(s.reviews)
    .where(
      and(
        eq(s.reviews.orderId, order.id),
        eq(s.reviews.userId, user.id),
        eq(s.reviews.kind, v.kind),
        v.kind === "PRODUCT" ? eq(s.reviews.productId, v.targetId) : eq(s.reviews.sellerId, v.targetId),
      ),
    )
    .get();
  if (existing) return { errors: { _: "You already reviewed this" } };

  db.transaction((tx) => {
    tx.insert(s.reviews)
      .values({ kind: v.kind, orderId: order.id, userId: user.id, rating: v.rating, comment: v.comment, sellerId: item.sellerId, productId: v.kind === "PRODUCT" ? item.productId : null })
      .run();
    if (v.kind === "PRODUCT") {
      const agg = tx.select({ a: avg(s.reviews.rating), c: count() }).from(s.reviews).where(and(eq(s.reviews.kind, "PRODUCT"), eq(s.reviews.productId, item.productId))).get()!;
      tx.update(s.products).set({ ratingAvg: Number(agg.a ?? 0), ratingCount: agg.c }).where(eq(s.products.id, item.productId)).run();
    } else {
      const agg = tx.select({ a: avg(s.reviews.rating), c: count() }).from(s.reviews).where(and(eq(s.reviews.kind, "SELLER"), eq(s.reviews.sellerId, item.sellerId))).get()!;
      tx.update(s.sellerProfiles).set({ ratingAvg: Number(agg.a ?? 0), ratingCount: agg.c }).where(eq(s.sellerProfiles.id, item.sellerId)).run();
    }
  });
  revalidatePath(`/orders/${order.id}`);
  return { ok: true, message: "Thanks for your review!" };
}

/** Buyer confirms the gift arrived: payouts for delivered sellers become releasable now. */
export async function confirmReceived(form: FormData) {
  const user = await requireUser();
  const orderId = String(form.get("orderId"));
  const order = db.select().from(s.orders).where(and(eq(s.orders.id, orderId), eq(s.orders.buyerId, user.id))).get();
  if (!order || order.status !== "DELIVERED") return;
  db.transaction((tx) => {
    tx.update(s.payouts).set({ releaseAfter: new Date() }).where(and(eq(s.payouts.orderId, orderId), eq(s.payouts.status, "HELD"))).run();
    tx.update(s.orders).set({ status: "COMPLETED" }).where(eq(s.orders.id, orderId)).run();
    orderEvent(orderId, "CONFIRMED", "Buyer confirmed the gift was received", user.id, tx);
  });
  revalidatePath(`/orders/${orderId}`);
}

const complaintSchema = z.object({
  orderId: z.string().optional(),
  subject: z.string().trim().min(3, "Add a short subject").max(120),
  body: z.string().trim().min(10, "Tell us what happened").max(4000),
});

/** Opens a complaint with a 15-day SLA. Complaints about an order put its payouts on hold. */
export async function openComplaint(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = complaintSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const v = parsed.data;
  let orderId: string | null = null;
  if (v.orderId) {
    const order = db.select().from(s.orders).where(and(eq(s.orders.id, v.orderId), eq(s.orders.buyerId, user.id))).get();
    if (!order) return { errors: { _: "Order not found" } };
    orderId = order.id;
  }
  db.transaction((tx) => {
    tx.insert(s.complaints)
      .values({ orderId, userId: user.id, subject: v.subject, body: v.body, dueAt: new Date(Date.now() + COMPLAINT_SLA_DAYS * 86400_000) })
      .run();
    if (orderId) {
      tx.update(s.payouts).set({ status: "ON_HOLD" }).where(and(eq(s.payouts.orderId, orderId), inArray(s.payouts.status, ["HELD", "READY"]))).run();
      orderEvent(orderId, "COMPLAINT", `Buyer reported a problem: ${v.subject}. Seller payouts on hold.`, user.id, tx);
    }
  });
  if (orderId) revalidatePath(`/orders/${orderId}`);
  return { ok: true, message: `We received your complaint and will respond within ${COMPLAINT_SLA_DAYS} days (usually much sooner).` };
}
