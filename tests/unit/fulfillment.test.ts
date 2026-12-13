import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { FulfillmentError, updateItemStatus } from "@/server/fulfillment";
import { makePaidOrder } from "../fixtures";

const get = {
  item: (id: string) => db.select().from(s.orderItems).where(eq(s.orderItems.id, id)).get()!,
  order: (id: string) => db.select().from(s.orders).where(eq(s.orders.id, id)).get()!,
  payout: (id: string) => db.select().from(s.payouts).where(eq(s.payouts.id, id)).get()!,
};

describe("fulfillment", () => {
  it("walks an item to DELIVERED and schedules payout release", () => {
    const f = makePaidOrder();
    const base = { itemId: f.item.id, sellerId: f.seller.id, actorId: f.sellerUser.id };
    updateItemStatus({ ...base, to: "ACCEPTED" });
    expect(get.order(f.order.id).status).toBe("IN_PROGRESS");
    updateItemStatus({ ...base, to: "OUT_FOR_DELIVERY" });
    const now = new Date("2026-12-20T05:00:00Z");
    updateItemStatus({ ...base, to: "DELIVERED", photoUrl: "/uploads/p.jpg", now });
    expect(get.item(f.item.id).status).toBe("DELIVERED");
    expect(get.order(f.order.id).status).toBe("DELIVERED");
    const p = get.payout(f.payout.id);
    expect(p.status).toBe("HELD");
    expect(p.releaseAfter?.getTime()).toBe(now.getTime() + 48 * 3600_000);
  });

  it("refuses DELIVERED without a photo (server-side)", () => {
    const f = makePaidOrder();
    const base = { itemId: f.item.id, sellerId: f.seller.id, actorId: f.sellerUser.id };
    updateItemStatus({ ...base, to: "ACCEPTED" });
    updateItemStatus({ ...base, to: "OUT_FOR_DELIVERY" });
    expect(() => updateItemStatus({ ...base, to: "DELIVERED" })).toThrow(FulfillmentError);
    expect(get.item(f.item.id).status).toBe("OUT_FOR_DELIVERY");
  });

  it("checks the OTP when given", () => {
    const f = makePaidOrder({ otp: "4821" });
    const base = { itemId: f.item.id, sellerId: f.seller.id, actorId: f.sellerUser.id };
    updateItemStatus({ ...base, to: "ACCEPTED" });
    updateItemStatus({ ...base, to: "OUT_FOR_DELIVERY" });
    expect(() => updateItemStatus({ ...base, to: "DELIVERED", photoUrl: "/x.jpg", otp: "0000" })).toThrow(/OTP/);
    updateItemStatus({ ...base, to: "DELIVERED", photoUrl: "/x.jpg", otp: "4821" });
    expect(get.item(f.item.id).status).toBe("DELIVERED");
  });

  it("blocks skipping steps and other sellers", () => {
    const f = makePaidOrder();
    const other = makePaidOrder();
    expect(() => updateItemStatus({ itemId: f.item.id, sellerId: f.seller.id, actorId: "x", to: "DELIVERED", photoUrl: "/x.jpg" })).toThrow(/Cannot move/);
    expect(() => updateItemStatus({ itemId: f.item.id, sellerId: other.seller.id, actorId: "x", to: "ACCEPTED" })).toThrow(/not found/);
  });

  it("refuses work on unpaid orders", () => {
    const f = makePaidOrder();
    db.update(s.orders).set({ status: "PENDING_PAYMENT" }).where(eq(s.orders.id, f.order.id)).run();
    expect(() => updateItemStatus({ itemId: f.item.id, sellerId: f.seller.id, actorId: "x", to: "ACCEPTED" })).toThrow(/not been paid/);
  });
});
