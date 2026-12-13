import type { PaymentProvider } from "./types";
import { PaymentError } from "./types";

export function paypalBase() {
  return process.env.PAYPAL_ENV === "live" && process.env.ALLOW_LIVE_PAYMENTS === "true" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
}

async function token() {
  const id = process.env.PAYPAL_CLIENT_ID;
  const secret = process.env.PAYPAL_CLIENT_SECRET;
  if (!id || !secret) throw new PaymentError("PayPal is not configured");
  const res = await fetch(`${paypalBase()}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  const json = await res.json();
  if (!res.ok) throw new PaymentError(json?.error_description ?? "PayPal auth failed");
  return json.access_token as string;
}

export async function paypal(path: string, body?: unknown, method = "POST") {
  const res = await fetch(`${paypalBase()}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = res.status === 204 ? {} : await res.json();
  if (!res.ok) throw new PaymentError(json?.message ?? `PayPal error ${res.status}`);
  return json;
}

const fmt = (minor: number) => (minor / 100).toFixed(2);

/** PayPal Orders v2: buyer approves on PayPal, then /api/paypal/return captures. */
export const paypalProvider: PaymentProvider = {
  id: "PAYPAL",
  async createCheckout(order, payment, urls) {
    const o = await paypal("/v2/checkout/orders", {
      intent: "CAPTURE",
      purchase_units: [
        {
          reference_id: payment.id,
          custom_id: payment.id,
          description: `Gift order ${order.number}`,
          amount: { currency_code: payment.currency, value: fmt(payment.amount) },
        },
      ],
      application_context: { return_url: urls.success, cancel_url: urls.cancel, shipping_preference: "NO_SHIPPING", user_action: "PAY_NOW" },
    });
    const approve = o.links?.find((l: { rel: string; href: string }) => l.rel === "approve" || l.rel === "payer-action");
    if (!approve) throw new PaymentError("PayPal did not return an approval link");
    return { redirectUrl: approve.href, providerRef: o.id };
  },
  async refund(payment, amount) {
    if (!payment.providerRef) throw new PaymentError("Missing PayPal capture id");
    const r = await paypal(`/v2/payments/captures/${payment.providerRef}/refund`, { amount: { currency_code: payment.currency, value: fmt(amount) } });
    return r.id;
  },
};

/** Captures an approved PayPal order. Returns the capture id and captured amount in minor units. */
export async function capturePaypalOrder(paypalOrderId: string) {
  const r = await paypal(`/v2/checkout/orders/${paypalOrderId}/capture`, {});
  const cap = r.purchase_units?.[0]?.payments?.captures?.[0];
  if (!cap || cap.status !== "COMPLETED") throw new PaymentError("PayPal capture not completed");
  return { captureId: cap.id as string, amount: Math.round(Number(cap.amount.value) * 100), paymentId: (cap.custom_id ?? r.purchase_units[0].reference_id) as string };
}

export async function verifyPaypalWebhook(headers: Headers, event: unknown): Promise<boolean> {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID;
  if (!webhookId) return false;
  const r = await paypal("/v1/notifications/verify-webhook-signature", {
    auth_algo: headers.get("paypal-auth-algo"),
    cert_url: headers.get("paypal-cert-url"),
    transmission_id: headers.get("paypal-transmission-id"),
    transmission_sig: headers.get("paypal-transmission-sig"),
    transmission_time: headers.get("paypal-transmission-time"),
    webhook_id: webhookId,
    webhook_event: event,
  });
  return r.verification_status === "SUCCESS";
}
