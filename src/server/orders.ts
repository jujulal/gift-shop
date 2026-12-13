import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { lineDeliveryFee } from "@/lib/domain/availability";
import { quote, type Quote } from "@/lib/domain/pricing";
import { payoutAmounts } from "@/lib/domain/escrow";
import { isSlotAvailable } from "@/lib/domain/delivery";
import { COMMISSION_BPS, type DeliverySlotId } from "@/lib/config";
import type { Currency } from "@/lib/money";
import type { CartLine } from "@/lib/cart";
import { orderEvent } from "./audit";

export class CheckoutError extends Error {}

export type CartView = {
  lines: {
    productId: string;
    slug: string;
    title: string;
    image: string | null;
    shopName: string;
    sellerId: string;
    listingType: "LOCAL" | "ANYWHERE";
    unitPriceNpr: number;
    quantity: number;
    stock: number;
    deliveryFeeNpr: number | null; // null: can't deliver to the chosen city
    problem: string | null;
  }[];
  quote: Quote | null;
  ok: boolean;
};

/** Resolves cart cookie lines against the catalog for a recipient city. */
export function buildCart(cart: CartLine[], city: string | null, currency: Currency): CartView {
  if (!cart.length) return { lines: [], quote: null, ok: false };
  const ids = cart.map((l) => l.productId);
  const rows = db
    .select({ product: s.products, seller: s.sellerProfiles })
    .from(s.products)
    .innerJoin(s.sellerProfiles, eq(s.products.sellerId, s.sellerProfiles.id))
    .where(inArray(s.products.id, ids))
    .all();
  const sellerIds = [...new Set(rows.map((r) => r.seller.id))];
  const areas = sellerIds.length ? db.select().from(s.deliveryAreas).where(inArray(s.deliveryAreas.sellerId, sellerIds)).all() : [];
  const images = db
    .select({ productId: s.productMedia.productId, url: s.productMedia.url, position: s.productMedia.position })
    .from(s.productMedia)
    .where(and(inArray(s.productMedia.productId, ids), eq(s.productMedia.kind, "IMAGE")))
    .all()
    .sort((a, b) => a.position - b.position);

  const lines: CartView["lines"] = [];
  for (const l of cart) {
    const r = rows.find((x) => x.product.id === l.productId);
    if (!r) continue;
    const { product: p, seller } = r;
    const fee = city ? lineDeliveryFee(p, areas.filter((a) => a.sellerId === seller.id), city) : null;
    let problem: string | null = null;
    if (!p.active || seller.status !== "APPROVED") problem = "No longer available";
    else if (p.stock < l.quantity) problem = p.stock ? `Only ${p.stock} left` : "Out of stock";
    else if (city && fee === null) problem = `${seller.shopName} doesn't deliver to ${city}`;
    lines.push({
      productId: p.id,
      slug: p.slug,
      title: p.title,
      image: images.find((m) => m.productId === p.id)?.url ?? null,
      shopName: seller.shopName,
      sellerId: seller.id,
      listingType: p.listingType,
      unitPriceNpr: p.priceNpr,
      quantity: l.quantity,
      stock: p.stock,
      deliveryFeeNpr: fee,
      problem,
    });
  }
  const ok = !!city && lines.length > 0 && lines.every((l) => !l.problem);
  const q = city && lines.every((l) => l.deliveryFeeNpr !== null)
    ? quote(lines.map((l) => ({ ...l, deliveryFeeNpr: l.deliveryFeeNpr ?? 0 })), currency)
    : null;
  return { lines, quote: q, ok };
}

export type RecipientInput = {
  recipientName: string;
  recipientPhone: string;
  recipientCity: string;
  recipientAddress: string;
  recipientLandmark?: string | null;
  recipientLat?: number | null;
  recipientLng?: number | null;
  giftMessage?: string | null;
  hideSender?: boolean;
  deliveryDate: string;
  deliverySlot: DeliverySlotId;
  buyerTimezone?: string | null;
};

function orderNumber() {
  return `MB-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}
function otp() {
  return String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, "0");
}

/** Creates a PENDING_PAYMENT order and a PENDING payment. Stock is taken when payment is captured. */
export function createOrder(input: {
  buyerId: string;
  cart: CartLine[];
  currency: Currency;
  provider: "STRIPE" | "PAYPAL" | "MOCK";
  recipient: RecipientInput;
  now?: Date;
}) {
  const r = input.recipient;
  if (!isSlotAvailable(r.deliveryDate, r.deliverySlot, input.now)) throw new CheckoutError("That delivery slot is no longer available. Please choose another.");
  const view = buildCart(input.cart, r.recipientCity, input.currency);
  if (!view.lines.length) throw new CheckoutError("Your cart is empty");
  const bad = view.lines.find((l) => l.problem);
  if (bad) throw new CheckoutError(`${bad.title}: ${bad.problem}`);
  const q = view.quote!;

  return db.transaction((tx) => {
    const order = tx
      .insert(s.orders)
      .values({
        ...r,
        number: orderNumber(),
        buyerId: input.buyerId,
        hideSender: !!r.hideSender,
        subtotalNpr: q.subtotalNpr,
        deliveryFeeNpr: q.deliveryFeeNpr,
        totalNpr: q.totalNpr,
        chargeCurrency: q.chargeCurrency,
        chargeAmount: q.chargeAmount,
        fxRate: q.fxRate,
      })
      .returning()
      .get();
    for (const l of q.lines) {
      const line = view.lines.find((x) => x.productId === l.productId)!;
      tx.insert(s.orderItems)
        .values({
          orderId: order.id,
          productId: l.productId,
          sellerId: l.sellerId,
          title: line.title,
          unitPriceNpr: l.unitPriceNpr,
          quantity: l.quantity,
          deliveryFeeNpr: l.chargedDeliveryNpr,
          deliveryOtp: otp(),
        })
        .run();
    }
    const payment = tx
      .insert(s.payments)
      .values({ orderId: order.id, provider: input.provider, currency: q.chargeCurrency, amount: q.chargeAmount })
      .returning()
      .get();
    orderEvent(order.id, "CREATED", `Order placed, awaiting ${input.provider === "PAYPAL" ? "PayPal" : "card"} payment`, input.buyerId, tx);
    return { order, payment };
  });
}

/**
 * Marks a payment captured. Idempotent: a second call for the same payment does nothing.
 * Money is now in the central account: the order becomes PAID, stock is taken and each
 * seller gets a HELD payout (their items + their delivery fees, minus commission).
 */
export function markPaymentCaptured(paymentId: string, providerRef: string | null, amount?: number) {
  return db.transaction((tx) => {
    const payment = tx.select().from(s.payments).where(eq(s.payments.id, paymentId)).get();
    if (!payment) throw new Error(`Payment ${paymentId} not found`);
    if (payment.status !== "PENDING") return { alreadyProcessed: true, orderId: payment.orderId };
    if (amount !== undefined && amount !== payment.amount) {
      tx.update(s.payments).set({ status: "FAILED", providerRef }).where(eq(s.payments.id, paymentId)).run();
      orderEvent(payment.orderId, "PAYMENT_MISMATCH", `Captured amount ${amount} does not match ${payment.amount}; flagged for support`, null, tx);
      return { alreadyProcessed: false, orderId: payment.orderId, mismatch: true };
    }
    const order = tx.select({ status: s.orders.status }).from(s.orders).where(eq(s.orders.id, payment.orderId)).get()!;
    if (order.status !== "PENDING_PAYMENT") {
      // The order was already paid by another payment (two tabs, retry, PayPal + card). Keep the money
      // recorded but never apply it to the order again; support must refund it.
      tx.update(s.payments)
        .set({ status: "CAPTURED", isDuplicate: true, providerRef: providerRef ?? payment.providerRef })
        .where(eq(s.payments.id, paymentId))
        .run();
      orderEvent(payment.orderId, "DUPLICATE_PAYMENT", `A second payment of ${(payment.amount / 100).toFixed(2)} ${payment.currency} was received for an already paid order. Flagged for refund.`, null, tx);
      return { alreadyProcessed: false, orderId: payment.orderId, duplicate: true };
    }
    tx.update(s.payments).set({ status: "CAPTURED", providerRef: providerRef ?? payment.providerRef }).where(eq(s.payments.id, paymentId)).run();
    tx.update(s.orders).set({ status: "PAID" }).where(eq(s.orders.id, payment.orderId)).run();
    const items = tx.select().from(s.orderItems).where(eq(s.orderItems.orderId, payment.orderId)).all();
    const bySeller = new Map<string, number>();
    for (const i of items) {
      tx.update(s.products)
        .set({ stock: sql`max(0, ${s.products.stock} - ${i.quantity})` })
        .where(eq(s.products.id, i.productId))
        .run();
      bySeller.set(i.sellerId, (bySeller.get(i.sellerId) ?? 0) + i.unitPriceNpr * i.quantity + i.deliveryFeeNpr);
    }
    for (const [sellerId, gross] of bySeller) {
      tx.insert(s.payouts).values({ sellerId, orderId: payment.orderId, ...payoutAmounts(gross, COMMISSION_BPS) }).onConflictDoNothing().run();
    }
    orderEvent(payment.orderId, "PAID", `Payment received (${(payment.amount / 100).toFixed(2)} ${payment.currency}) and held until delivery`, null, tx);
    return { alreadyProcessed: false, orderId: payment.orderId };
  });
}

export function markPaymentFailed(paymentId: string, reason: string) {
  const payment = db.select().from(s.payments).where(eq(s.payments.id, paymentId)).get();
  if (!payment || payment.status !== "PENDING") return;
  db.update(s.payments).set({ status: "FAILED" }).where(eq(s.payments.id, paymentId)).run();
  orderEvent(payment.orderId, "PAYMENT_FAILED", reason);
}

export function buyerOrders(buyerId: string) {
  return db.select().from(s.orders).where(eq(s.orders.buyerId, buyerId)).orderBy(desc(s.orders.createdAt)).all();
}

export function orderDetail(orderId: string) {
  const order = db.select().from(s.orders).where(eq(s.orders.id, orderId)).get();
  if (!order) return null;
  const items = db
    .select({ item: s.orderItems, shopName: s.sellerProfiles.shopName, shopSlug: s.sellerProfiles.slug, productSlug: s.products.slug })
    .from(s.orderItems)
    .innerJoin(s.sellerProfiles, eq(s.sellerProfiles.id, s.orderItems.sellerId))
    .innerJoin(s.products, eq(s.products.id, s.orderItems.productId))
    .where(eq(s.orderItems.orderId, orderId))
    .all();
  const payments = db.select().from(s.payments).where(eq(s.payments.orderId, orderId)).orderBy(desc(s.payments.createdAt)).all();
  const events = db.select().from(s.orderEvents).where(eq(s.orderEvents.orderId, orderId)).orderBy(s.orderEvents.createdAt).all();
  const payouts = db
    .select({ payout: s.payouts, shopName: s.sellerProfiles.shopName })
    .from(s.payouts)
    .innerJoin(s.sellerProfiles, eq(s.sellerProfiles.id, s.payouts.sellerId))
    .where(eq(s.payouts.orderId, orderId))
    .all();
  return { order, items, payments, events, payouts };
}
