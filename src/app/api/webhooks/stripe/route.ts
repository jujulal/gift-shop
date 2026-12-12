import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { verifyStripeSignature } from "@/server/payments/stripe";
import { claimWebhookEvent } from "@/server/webhooks";
import { markPaymentCaptured, markPaymentFailed } from "@/server/orders";

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return new Response("Stripe webhook not configured", { status: 503 });
  const payload = await req.text();
  if (!verifyStripeSignature(payload, req.headers.get("stripe-signature"), secret)) return new Response("Bad signature", { status: 400 });
  const event = JSON.parse(payload);
  if (!claimWebhookEvent("STRIPE", event.id, event.type)) return Response.json({ received: true, duplicate: true });

  const obj = event.data?.object ?? {};
  const paymentId: string | undefined = obj.metadata?.paymentId ?? obj.client_reference_id;
  if (paymentId) {
    const exists = db.select({ id: s.payments.id }).from(s.payments).where(eq(s.payments.id, paymentId)).get();
    if (exists) {
      if (event.type === "checkout.session.completed" && obj.payment_status === "paid") {
        markPaymentCaptured(paymentId, obj.payment_intent ?? obj.id, obj.amount_total);
      } else if (event.type === "checkout.session.async_payment_succeeded") {
        markPaymentCaptured(paymentId, obj.payment_intent ?? obj.id, obj.amount_total);
      } else if (event.type === "checkout.session.async_payment_failed" || event.type === "checkout.session.expired") {
        markPaymentFailed(paymentId, `Card payment ${event.type.endsWith("expired") ? "expired" : "failed"}`);
      }
    }
  }
  return Response.json({ received: true });
}
