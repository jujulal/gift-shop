import crypto from "node:crypto";
import type { PaymentProvider } from "./types";
import { PaymentError } from "./types";

const API = "https://api.stripe.com/v1";

function key() {
  const k = process.env.STRIPE_SECRET_KEY;
  if (!k) throw new PaymentError("Stripe is not configured");
  if (k.startsWith("sk_live_") && process.env.ALLOW_LIVE_PAYMENTS !== "true") throw new PaymentError("Live Stripe keys are disabled in this environment");
  return k;
}

async function stripe(path: string, params: Record<string, string>) {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key()}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
  });
  const json = await res.json();
  if (!res.ok) throw new PaymentError(json?.error?.message ?? `Stripe error ${res.status}`);
  return json;
}

/** Stripe Checkout (hosted page): supports cards, Apple Pay and Google Pay. */
export const stripeProvider: PaymentProvider = {
  id: "STRIPE",
  async createCheckout(order, payment, urls) {
    const session = await stripe("/checkout/sessions", {
      mode: "payment",
      success_url: urls.success,
      cancel_url: urls.cancel,
      client_reference_id: payment.id,
      "metadata[paymentId]": payment.id,
      "metadata[orderNumber]": order.number,
      "payment_intent_data[metadata][paymentId]": payment.id,
      "line_items[0][quantity]": "1",
      "line_items[0][price_data][currency]": payment.currency.toLowerCase(),
      "line_items[0][price_data][unit_amount]": String(payment.amount),
      "line_items[0][price_data][product_data][name]": `Gift order ${order.number} to ${order.recipientCity}`,
    });
    return { redirectUrl: session.url, providerRef: session.id };
  },
  async refund(payment, amount) {
    if (!payment.providerRef) throw new PaymentError("Missing Stripe reference");
    // providerRef holds the PaymentIntent id once the webhook has run
    const r = await stripe("/refunds", { payment_intent: payment.providerRef, amount: String(amount) });
    return r.id;
  },
};

/** Verifies a Stripe-Signature header (t=...,v1=...) with a 5 minute tolerance. */
export function verifyStripeSignature(payload: string, header: string | null, secret: string, now = Date.now()): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]));
  const t = Number(parts.t);
  const sigs = header
    .split(",")
    .filter((p) => p.startsWith("v1="))
    .map((p) => p.slice(3));
  if (!t || !sigs.length) return false;
  if (Math.abs(now / 1000 - t) > 300) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  return sigs.some((sig) => sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)));
}
