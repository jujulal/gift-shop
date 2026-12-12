import { describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { createOrder, markPaymentCaptured, CheckoutError } from "@/server/orders";
import { releaseDuePayouts, markPayoutPaid, setPayoutHold } from "@/server/payouts";
import { refundOrder, RefundError } from "@/server/refunds";
import { updateItemStatus } from "@/server/fulfillment";
import { verifyStripeSignature } from "@/server/payments/stripe";
import { claimWebhookEvent } from "@/server/webhooks";
import { makePaidOrder } from "../fixtures";

const NOW = new Date("2026-12-15T00:00:00Z"); // 05:45 NPT

function newOrder() {
  const f = makePaidOrder(); // gives us a seller + product
  const { order, payment } = createOrder({
    buyerId: f.buyer.id,
    cart: [{ productId: f.product.id, quantity: 2 }],
    currency: "USD",
    provider: "MOCK",
    now: NOW,
    recipient: {
      recipientName: "Aama",
      recipientPhone: "+9779812345678",
      recipientCity: "Kathmandu",
      recipientAddress: "Baneshwor",
      deliveryDate: "2026-12-16",
      deliverySlot: "morning",
    },
  });
  return { f, order, payment };
}

describe("checkout and capture", () => {
  it("creates a pending order with server-side prices and one local delivery fee", () => {
    const { order, payment } = newOrder();
    expect(order.status).toBe("PENDING_PAYMENT");
    expect(order.subtotalNpr).toBe(200000);
    expect(order.deliveryFeeNpr).toBe(15000);
    expect(payment.amount).toBe(order.chargeAmount);
  });

  it("rejects cities the seller does not serve and past slots", () => {
    const f = makePaidOrder();
    const base = { buyerId: f.buyer.id, cart: [{ productId: f.product.id, quantity: 1 }], currency: "USD" as const, provider: "MOCK" as const, now: NOW };
    const r = { recipientName: "A", recipientPhone: "+9779812345678", recipientAddress: "x", deliveryDate: "2026-12-16", deliverySlot: "morning" as const };
    expect(() => createOrder({ ...base, recipient: { ...r, recipientCity: "Pokhara" } })).toThrow(CheckoutError);
    expect(() => createOrder({ ...base, recipient: { ...r, recipientCity: "Kathmandu", deliveryDate: "2026-12-15" } })).toThrow(/slot/);
  });

  it("capture is idempotent, takes stock once and creates one HELD payout", () => {
    const { f, order, payment } = newOrder();
    expect(markPaymentCaptured(payment.id, "ref1", payment.amount).alreadyProcessed).toBe(false);
    expect(markPaymentCaptured(payment.id, "ref1", payment.amount).alreadyProcessed).toBe(true);
    expect(db.select().from(s.orders).where(eq(s.orders.id, order.id)).get()!.status).toBe("PAID");
    expect(db.select().from(s.products).where(eq(s.products.id, f.product.id)).get()!.stock).toBe(3);
    const payouts = db.select().from(s.payouts).where(eq(s.payouts.orderId, order.id)).all();
    expect(payouts).toHaveLength(1);
    expect(payouts[0]).toMatchObject({ status: "HELD", grossNpr: 215000, commissionNpr: 21500, netNpr: 193500 });
  });

  it("flags a captured amount that does not match", () => {
    const { payment } = newOrder();
    expect(markPaymentCaptured(payment.id, "ref", payment.amount - 1).mismatch).toBe(true);
    expect(db.select().from(s.payments).where(eq(s.payments.id, payment.id)).get()!.status).toBe("FAILED");
  });
});

describe("escrow release and payout", () => {
  it("releases only after delivery + hold, pays once", () => {
    const { f, order, payment } = newOrder();
    markPaymentCaptured(payment.id, "r", payment.amount);
    const item = db.select().from(s.orderItems).where(eq(s.orderItems.orderId, order.id)).get()!;
    const payout = () => db.select().from(s.payouts).where(eq(s.payouts.orderId, order.id)).get()!;
    expect(releaseDuePayouts(new Date("2030-01-01"))).toBeGreaterThanOrEqual(0);
    expect(payout().status).toBe("HELD"); // not delivered yet
    const base = { itemId: item.id, sellerId: f.seller.id, actorId: f.sellerUser.id };
    updateItemStatus({ ...base, to: "ACCEPTED" });
    updateItemStatus({ ...base, to: "OUT_FOR_DELIVERY" });
    updateItemStatus({ ...base, to: "DELIVERED", photoUrl: "/p.jpg", now: NOW });
    releaseDuePayouts(new Date(NOW.getTime() + 47 * 3600_000));
    expect(payout().status).toBe("HELD");
    releaseDuePayouts(new Date(NOW.getTime() + 49 * 3600_000));
    expect(payout().status).toBe("READY");
    markPayoutPaid(payout().id, "NABIL-123", "admin");
    expect(payout()).toMatchObject({ status: "PAID", paidReference: "NABIL-123" });
    expect(() => markPayoutPaid(payout().id, "again", "admin")).toThrow();
  });

  it("hold blocks release until support releases", () => {
    const { order, payment } = newOrder();
    markPaymentCaptured(payment.id, "r", payment.amount);
    setPayoutHold(order.id, true, "support");
    const p = () => db.select().from(s.payouts).where(eq(s.payouts.orderId, order.id)).get()!;
    db.update(s.payouts).set({ releaseAfter: new Date(0) }).where(eq(s.payouts.orderId, order.id)).run();
    releaseDuePayouts();
    expect(p().status).toBe("ON_HOLD");
    setPayoutHold(order.id, false, "support");
    releaseDuePayouts();
    expect(p().status).toBe("READY");
  });
});

describe("refunds", () => {
  it("partial then full refund", async () => {
    const { order, payment } = newOrder();
    markPaymentCaptured(payment.id, "r", payment.amount);
    await refundOrder({ orderId: order.id, amount: 100, reason: "late", actorId: "support" });
    expect(db.select().from(s.orders).where(eq(s.orders.id, order.id)).get()!.status).toBe("PARTIALLY_REFUNDED");
    expect(db.select().from(s.payouts).where(eq(s.payouts.orderId, order.id)).get()!.status).toBe("ON_HOLD");
    await expect(refundOrder({ orderId: order.id, amount: payment.amount, reason: "x", actorId: "s" })).rejects.toThrow(RefundError);
    await refundOrder({ orderId: order.id, reason: "damaged", actorId: "support" });
    const pay = db.select().from(s.payments).where(eq(s.payments.id, payment.id)).get()!;
    expect(pay).toMatchObject({ status: "REFUNDED", refundedAmount: payment.amount });
    expect(db.select().from(s.orders).where(eq(s.orders.id, order.id)).get()!.status).toBe("REFUNDED");
    expect(db.select().from(s.payouts).where(eq(s.payouts.orderId, order.id)).get()!.status).toBe("CANCELLED");
  });

  it("refuses refunds on unpaid orders", async () => {
    const { order } = newOrder();
    await expect(refundOrder({ orderId: order.id, reason: "x", actorId: "s" })).rejects.toThrow(/No captured payment/);
  });
});

describe("webhooks", () => {
  it("verifies Stripe signatures", () => {
    const secret = "whsec_test";
    const payload = '{"id":"evt_1"}';
    const t = Math.floor(Date.now() / 1000);
    const sig = crypto.createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
    expect(verifyStripeSignature(payload, `t=${t},v1=${sig}`, secret)).toBe(true);
    expect(verifyStripeSignature(payload + " ", `t=${t},v1=${sig}`, secret)).toBe(false);
    expect(verifyStripeSignature(payload, `t=${t - 1000},v1=${sig}`, secret)).toBe(false);
    expect(verifyStripeSignature(payload, null, secret)).toBe(false);
  });
  it("claims each provider event once", () => {
    expect(claimWebhookEvent("STRIPE", "evt_dup", "x")).toBe(true);
    expect(claimWebhookEvent("STRIPE", "evt_dup", "x")).toBe(false);
    expect(claimWebhookEvent("PAYPAL", "evt_dup", "x")).toBe(true);
  });
});
