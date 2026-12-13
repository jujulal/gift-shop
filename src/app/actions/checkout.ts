"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { getCart, saveCart } from "@/lib/cart";
import { getCurrency } from "@/lib/prefs";
import { city, fieldErrors, nepaliPhone } from "@/lib/validation";
import { DELIVERY_SLOTS } from "@/lib/config";
import { CheckoutError, createOrder, markPaymentCaptured, markPaymentFailed } from "@/server/orders";
import { mockAllowed, PaymentError, providerFor } from "@/server/payments";
import type { FormState } from "./auth";

const optionalNumber = z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().finite().nullable());

const checkoutSchema = z.object({
  recipientName: z.string().trim().min(2, "Enter the recipient's name").max(100),
  recipientPhone: nepaliPhone,
  recipientCity: city,
  recipientAddress: z.string().trim().min(5, "Enter the street address or tole").max(300),
  recipientLandmark: z.string().trim().max(200).optional(),
  recipientLat: optionalNumber.refine((v) => v === null || (v > 26 && v < 31), "Pin must be inside Nepal"),
  recipientLng: optionalNumber.refine((v) => v === null || (v > 80 && v < 89), "Pin must be inside Nepal"),
  giftMessage: z.string().trim().max(500).optional(),
  hideSender: z.literal("on").optional(),
  deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a delivery date"),
  deliverySlot: z.enum(DELIVERY_SLOTS.map((d) => d.id) as [string, ...string[]], { message: "Choose a time slot" }),
  buyerTimezone: z.string().max(60).optional(),
  payMethod: z.enum(["CARD", "PAYPAL"]),
});

async function origin() {
  const h = await headers();
  return process.env.APP_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}

export async function placeOrder(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser(undefined, "/checkout");
  const parsed = checkoutSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const v = parsed.data;
  const cart = await getCart();
  const currency = await getCurrency();
  const provider = providerFor(v.payMethod);

  let created;
  try {
    created = createOrder({
      buyerId: user.id,
      cart,
      currency,
      provider: provider.id,
      recipient: {
        recipientName: v.recipientName,
        recipientPhone: v.recipientPhone,
        recipientCity: v.recipientCity,
        recipientAddress: v.recipientAddress,
        recipientLandmark: v.recipientLandmark || null,
        recipientLat: v.recipientLat,
        recipientLng: v.recipientLng,
        giftMessage: v.giftMessage || null,
        hideSender: v.hideSender === "on",
        deliveryDate: v.deliveryDate,
        deliverySlot: v.deliverySlot as (typeof DELIVERY_SLOTS)[number]["id"],
        buyerTimezone: v.buyerTimezone || null,
      },
    });
  } catch (e) {
    if (e instanceof CheckoutError) return { errors: { _: e.message } };
    throw e;
  }

  const base = await origin();
  const { order, payment } = created;
  let redirectUrl: string;
  try {
    const session = await provider.createCheckout(order, payment, {
      success:
        provider.id === "PAYPAL" ? `${base}/api/paypal/return?payment=${payment.id}` : `${base}/orders/${order.id}?placed=1`,
      cancel: `${base}/orders/${order.id}?cancelled=1`,
    });
    if (session.providerRef) db.update(s.payments).set({ providerRef: session.providerRef }).where(eq(s.payments.id, payment.id)).run();
    redirectUrl = session.redirectUrl;
  } catch (e) {
    markPaymentFailed(payment.id, e instanceof Error ? e.message : "Payment could not start");
    if (e instanceof PaymentError) return { errors: { _: `Payment could not start: ${e.message}` } };
    throw e;
  }
  await saveCart([]);
  redirect(redirectUrl);
}

/** Completes a payment on the mock provider page (development only). */
export async function completeMockPayment(form: FormData) {
  if (!mockAllowed()) throw new Error("Mock payments are disabled");
  const user = await requireUser();
  const paymentId = String(form.get("paymentId"));
  const outcome = String(form.get("outcome"));
  const payment = db.select().from(s.payments).where(eq(s.payments.id, paymentId)).get();
  if (!payment || payment.provider !== "MOCK") redirect("/orders");
  const order = db.select().from(s.orders).where(eq(s.orders.id, payment.orderId)).get()!;
  if (order.buyerId !== user.id) redirect("/orders");
  if (outcome === "success") markPaymentCaptured(payment.id, `mock_${payment.id}`, payment.amount);
  else markPaymentFailed(payment.id, "Card was declined (test)");
  redirect(`/orders/${order.id}?${outcome === "success" ? "placed" : "cancelled"}=1`);
}

/** Starts a new payment attempt for an unpaid order. */
export async function retryPayment(form: FormData) {
  const user = await requireUser();
  const orderId = String(form.get("orderId"));
  const method = form.get("payMethod") === "PAYPAL" ? "PAYPAL" : "CARD";
  const order = db.select().from(s.orders).where(eq(s.orders.id, orderId)).get();
  if (!order || order.buyerId !== user.id || order.status !== "PENDING_PAYMENT") redirect("/orders");
  const provider = providerFor(method);
  const payment = db
    .insert(s.payments)
    .values({ orderId, provider: provider.id, currency: order.chargeCurrency, amount: order.chargeAmount })
    .returning()
    .get();
  const base = await origin();
  const session = await provider.createCheckout(order, payment, {
    success: provider.id === "PAYPAL" ? `${base}/api/paypal/return?payment=${payment.id}` : `${base}/orders/${order.id}?placed=1`,
    cancel: `${base}/orders/${order.id}?cancelled=1`,
  });
  if (session.providerRef) db.update(s.payments).set({ providerRef: session.providerRef }).where(eq(s.payments.id, payment.id)).run();
  redirect(session.redirectUrl);
}
