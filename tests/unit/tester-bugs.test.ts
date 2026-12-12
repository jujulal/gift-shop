/* Regression tests for bugs found by the tester (issue 8). Marked .fails until fixed; flip to `it` once the fix lands. */
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { createOrder, markPaymentCaptured } from "@/server/orders";
import { makePaidOrder } from "../fixtures";

const NOW = new Date("2026-12-15T00:00:00Z");

describe("double payment for one order", () => {
  it.fails("a second captured payment does not take stock again and is flagged for refund", () => {
    const f = makePaidOrder();
    const { order, payment } = createOrder({
      buyerId: f.buyer.id,
      cart: [{ productId: f.product.id, quantity: 2 }],
      currency: "USD",
      provider: "MOCK",
      now: NOW,
      recipient: { recipientName: "Aama", recipientPhone: "+9779812345678", recipientCity: "Kathmandu", recipientAddress: "Baneshwor", deliveryDate: "2026-12-16", deliverySlot: "morning" },
    });
    // buyer opened the pay page twice (e.g. retryPayment or two PayPal tabs): a second PENDING payment exists
    const second = db.insert(s.payments).values({ orderId: order.id, provider: "MOCK", currency: payment.currency, amount: payment.amount }).returning().get();
    const stockBefore = db.select().from(s.products).where(eq(s.products.id, f.product.id)).get()!.stock;
    markPaymentCaptured(payment.id, "ref1", payment.amount);
    markPaymentCaptured(second.id, "ref2", second.amount);
    const stockAfter = db.select().from(s.products).where(eq(s.products.id, f.product.id)).get()!.stock;
    expect(stockBefore - stockAfter).toBe(2); // taken once, not twice
    const events = db.select().from(s.orderEvents).where(eq(s.orderEvents.orderId, order.id)).all();
    expect(events.some((e) => /duplicate|refund/i.test(e.type + e.message))).toBe(true);
  });
});
