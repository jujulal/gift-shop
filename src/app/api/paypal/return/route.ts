import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { capturePaypalOrder } from "@/server/payments/paypal";
import { markPaymentCaptured } from "@/server/orders";

/** Buyer comes back from PayPal with ?token=<paypal order id>&payment=<our payment id>. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get("token");
  const paymentId = url.searchParams.get("payment");
  const payment = paymentId ? db.select().from(s.payments).where(eq(s.payments.id, paymentId)).get() : null;
  if (!token || !payment || payment.providerRef !== token) return NextResponse.redirect(new URL("/orders?payment=invalid", url));
  try {
    const cap = await capturePaypalOrder(token);
    markPaymentCaptured(payment.id, cap.captureId, cap.amount);
  } catch {
    // The webhook may still complete it; the order page shows the live status.
  }
  return NextResponse.redirect(new URL(`/orders/${payment.orderId}?placed=1`, url));
}
