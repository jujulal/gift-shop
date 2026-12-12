"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { fieldErrors } from "@/lib/validation";
import { refundOrder, RefundError } from "@/server/refunds";
import { markPayoutPaid, PayoutError, setPayoutHold } from "@/server/payouts";
import { PaymentError } from "@/server/payments";
import { audit, orderEvent } from "@/server/audit";
import type { FormState } from "./auth";

const staff = ["SUPPORT", "ADMIN"] as const;

export async function addNote(form: FormData) {
  const user = await requireUser([...staff]);
  const body = String(form.get("body") ?? "").trim().slice(0, 4000);
  const orderId = (form.get("orderId") as string) || null;
  const complaintId = (form.get("complaintId") as string) || null;
  if (!body) return;
  db.insert(s.supportNotes).values({ orderId, complaintId, authorId: user.id, body }).run();
  if (orderId) revalidatePath(`/support/orders/${orderId}`);
  revalidatePath("/support/complaints");
}

const refundSchema = z.object({
  orderId: z.string().min(1),
  mode: z.enum(["FULL", "PARTIAL"]),
  amount: z.coerce.number().optional(),
  reason: z.string().trim().min(3, "Give a reason").max(300),
});

export async function refund(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser([...staff]);
  const parsed = refundSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const v = parsed.data;
  if (v.mode === "PARTIAL" && !(v.amount && v.amount > 0)) return { errors: { amount: "Enter the amount to refund" } };
  try {
    const r = await refundOrder({
      orderId: v.orderId,
      amount: v.mode === "PARTIAL" ? Math.round(v.amount! * 100) : undefined,
      reason: v.reason,
      actorId: user.id,
    });
    revalidatePath(`/support/orders/${v.orderId}`);
    return { ok: true, message: `${r.full ? "Full" : "Partial"} refund issued (${r.refundRef})` };
  } catch (e) {
    if (e instanceof RefundError || e instanceof PaymentError) return { errors: { _: e.message } };
    throw e;
  }
}

export async function holdPayouts(form: FormData) {
  const user = await requireUser([...staff]);
  const orderId = String(form.get("orderId"));
  setPayoutHold(orderId, form.get("hold") === "1", user.id, (form.get("sellerId") as string) || undefined);
  revalidatePath(`/support/orders/${orderId}`);
}

export async function cancelItem(form: FormData) {
  const user = await requireUser([...staff]);
  const itemId = String(form.get("itemId"));
  const item = db.select().from(s.orderItems).where(eq(s.orderItems.id, itemId)).get();
  if (!item || !["PENDING", "ACCEPTED", "OUT_FOR_DELIVERY"].includes(item.status)) return;
  db.update(s.orderItems).set({ status: "CANCELLED" }).where(eq(s.orderItems.id, itemId)).run();
  orderEvent(item.orderId, "ITEM_CANCELLED", `${item.title} was cancelled by support. A refund follows separately.`, user.id);
  audit(user.id, "ITEM_CANCELLED", "order_item", itemId);
  revalidatePath(`/support/orders/${item.orderId}`);
}

export async function setComplaintStatus(form: FormData) {
  const user = await requireUser([...staff]);
  const id = String(form.get("complaintId"));
  const status = String(form.get("status")) as "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  if (!["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"].includes(status)) return;
  db.update(s.complaints)
    .set({ status, resolvedAt: status === "RESOLVED" || status === "CLOSED" ? new Date() : null })
    .where(eq(s.complaints.id, id))
    .run();
  audit(user.id, `COMPLAINT_${status}`, "complaint", id);
  revalidatePath("/support/complaints");
}

export async function payPayout(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser(["ADMIN"]);
  const id = String(form.get("payoutId"));
  const reference = String(form.get("reference") ?? "").trim();
  if (reference.length < 3) return { errors: { reference: "Enter the bank / wallet transfer reference" } };
  try {
    markPayoutPaid(id, reference, user.id);
  } catch (e) {
    if (e instanceof PayoutError) return { errors: { _: e.message } };
    throw e;
  }
  revalidatePath("/admin/payouts");
  return { ok: true, message: "Marked paid" };
}

export async function refundDuplicate(form: FormData) {
  const user = await requireUser([...staff]);
  const orderId = String(form.get("orderId"));
  const paymentId = String(form.get("paymentId"));
  try {
    await refundOrder({ orderId, paymentId, reason: "Duplicate payment", actorId: user.id });
  } catch (e) {
    if (!(e instanceof RefundError || e instanceof PaymentError)) throw e;
  }
  revalidatePath(`/support/orders/${orderId}`);
}
