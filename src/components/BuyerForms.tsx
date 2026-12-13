"use client";

import { useActionState } from "react";
import { openComplaint, submitReview } from "@/app/actions/buyer";
import type { FormState } from "@/app/actions/auth";
import { FieldError } from "./ui";

export function ReviewForm({ orderId, kind, targetId, label }: { orderId: string; kind: "PRODUCT" | "SELLER"; targetId: string; label: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitReview, undefined);
  if (state?.ok) return <p className="text-sm text-green-700">{state.message}</p>;
  return (
    <form action={action} className="space-y-2 rounded-lg border border-stone-200 p-3">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="targetId" value={targetId} />
      <p className="text-sm font-medium">{label}</p>
      <div className="flex flex-row-reverse justify-end gap-1 text-2xl" role="radiogroup" aria-label="Rating">
        {[5, 4, 3, 2, 1].map((n) => (
          <label key={n} className="cursor-pointer text-stone-300 has-[:checked]:text-accent-400 [label:has(:checked)~&]:text-accent-400">
            <input type="radio" name="rating" value={n} className="sr-only" required aria-label={`${n} stars`} />★
          </label>
        ))}
      </div>
      <textarea name="comment" rows={2} placeholder="How was it?" className="input" />
      <FieldError msg={state?.errors?.rating ?? state?.errors?._} />
      <button className="btn-secondary !py-1.5" disabled={pending}>Submit review</button>
    </form>
  );
}

export function ComplaintForm({ orderId }: { orderId?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(openComplaint, undefined);
  if (state?.ok) return <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{state.message}</p>;
  return (
    <form action={action} className="space-y-3">
      {orderId && <input type="hidden" name="orderId" value={orderId} />}
      <div>
        <label className="label" htmlFor="subject">Subject</label>
        <input id="subject" name="subject" className="input" required />
        <FieldError msg={state?.errors?.subject} />
      </div>
      <div>
        <label className="label" htmlFor="body">What happened?</label>
        <textarea id="body" name="body" rows={4} className="input" required />
        <FieldError msg={state?.errors?.body ?? state?.errors?._} />
      </div>
      <button className="btn-secondary" disabled={pending}>Send to support</button>
    </form>
  );
}
