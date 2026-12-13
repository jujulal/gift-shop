"use client";

import { useActionState } from "react";
import { updateOrderItem } from "@/app/actions/seller";
import type { FormState } from "@/app/actions/auth";
import { FieldError } from "../ui";

const LABELS: Record<string, string> = { ACCEPTED: "Accept order", OUT_FOR_DELIVERY: "Out for delivery", DELIVERED: "Mark delivered" };

export function ItemStatusForm({ itemId, next }: { itemId: string; next: string[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateOrderItem, undefined);
  if (!next.length) return null;
  const to = next[0];
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="itemId" value={itemId} />
      <input type="hidden" name="to" value={to} />
      {to === "DELIVERED" && (
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor={`photo-${itemId}`}>Delivery photo (required)</label>
            <input id={`photo-${itemId}`} name="photo" type="file" accept="image/*" capture="environment" required className="input" />
            <FieldError msg={state?.errors?.photo} />
          </div>
          <div>
            <label className="label" htmlFor={`otp-${itemId}`}>Recipient OTP (optional)</label>
            <input id={`otp-${itemId}`} name="otp" inputMode="numeric" maxLength={6} className="input" />
          </div>
        </div>
      )}
      {state?.errors?._ && <p className="text-sm text-red-600">{state.errors._}</p>}
      <button className="btn-primary !py-2" disabled={pending}>{pending ? "Saving..." : LABELS[to]}</button>
    </form>
  );
}
