import "server-only";
import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { BRAND } from "@/lib/config";

/** Events that email the buyer. */
const BUYER_EMAILS: Record<string, (orderNo: string, msg: string) => string> = {
  PAID: (n) => `We received your payment for order ${n}. The shop has been notified.`,
  ITEM_ACCEPTED: (_n, m) => m,
  ITEM_OUT_FOR_DELIVERY: (_n, m) => `${m}. Your gift is on its way!`,
  ITEM_DELIVERED: (_n, m) => `${m}. Open your order to see the delivery photo.`,
  REFUND: (_n, m) => m,
  PAYMENT_FAILED: (n) => `Payment for order ${n} did not go through. You can try again from your order page.`,
};

/**
 * Sends a status email. Uses Resend when RESEND_API_KEY is set, otherwise logs (dev).
 * Runs after the current transaction (fire and forget) so a mail outage never blocks an order.
 */
export function notifyOrderEvent(orderId: string, type: string, message: string) {
  const tmpl = BUYER_EMAILS[type];
  if (!tmpl) return;
  setTimeout(() => {
    try {
      const row = db
        .select({ number: s.orders.number, email: s.users.email, name: s.users.name })
        .from(s.orders)
        .innerJoin(s.users, eq(s.users.id, s.orders.buyerId))
        .where(eq(s.orders.id, orderId))
        .get();
      if (!row) return;
      const url = `${process.env.APP_URL ?? "http://localhost:3000"}/orders/${orderId}`;
      void sendEmail(row.email, `${BRAND.name}: order ${row.number} update`, `Hi ${row.name},\n\n${tmpl(row.number, message)}\n\nTrack it here: ${url}\n\n${BRAND.name}`);
    } catch (e) {
      console.error("notify failed", e);
    }
  }, 0);
}

export async function sendEmail(to: string, subject: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.NODE_ENV !== "test") console.info(`[email] to=${to} subject="${subject}"`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM ?? `${BRAND.name} <no-reply@mayabox.app>`, to, subject, text }),
  });
  if (!res.ok) console.error("email failed", res.status, await res.text());
}
