import { verifyPaypalWebhook } from "@/server/payments/paypal";
import { claimWebhookEvent } from "@/server/webhooks";
import { markPaymentCaptured, markPaymentFailed } from "@/server/orders";
import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";

export async function POST(req: Request) {
  const event = await req.json();
  if (!(await verifyPaypalWebhook(req.headers, event))) return new Response("Bad signature", { status: 400 });
  if (!claimWebhookEvent("PAYPAL", event.id, event.event_type)) return Response.json({ received: true, duplicate: true });
  const r = event.resource ?? {};
  const paymentId: string | undefined = r.custom_id;
  if (paymentId && db.select({ id: s.payments.id }).from(s.payments).where(eq(s.payments.id, paymentId)).get()) {
    if (event.event_type === "PAYMENT.CAPTURE.COMPLETED") markPaymentCaptured(paymentId, r.id, Math.round(Number(r.amount?.value) * 100));
    if (event.event_type === "PAYMENT.CAPTURE.DENIED") markPaymentFailed(paymentId, "PayPal payment denied");
  }
  return Response.json({ received: true });
}
