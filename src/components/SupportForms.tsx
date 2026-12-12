"use client";

import { useActionState, useState } from "react";
import { payPayout, refund } from "@/app/actions/support";
import type { FormState } from "@/app/actions/auth";
import { FieldError } from "./ui";

export function RefundForm({ orderId, currency, remaining }: { orderId: string; currency: string; remaining: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(refund, undefined);
  const [mode, setMode] = useState("FULL");
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="orderId" value={orderId} />
      <div className="flex gap-2 text-sm">
        {["FULL", "PARTIAL"].map((m) => (
          <label key={m} className="flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
            <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} />
            {m === "FULL" ? `Full (${(remaining / 100).toFixed(2)} ${currency})` : "Partial"}
          </label>
        ))}
      </div>
      {mode === "PARTIAL" && (
        <div>
          <label className="label" htmlFor="amount">Amount ({currency})</label>
          <input id="amount" name="amount" type="number" step="0.01" min="0.01" max={remaining / 100} className="input sm:max-w-40" />
          <FieldError msg={state?.errors?.amount} />
        </div>
      )}
      <div>
        <label className="label" htmlFor="reason">Reason</label>
        <input id="reason" name="reason" className="input" placeholder="e.g. cake damaged, late delivery" />
        <FieldError msg={state?.errors?.reason} />
      </div>
      {state?.errors?._ && <p className="text-sm text-red-600">{state.errors._}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
      <button className="btn-danger" disabled={pending} onClick={(e) => { if (!confirm("Issue this refund to the buyer? This sends money back through the payment provider.")) e.preventDefault(); }}>
        {pending ? "Refunding..." : "Issue refund"}
      </button>
    </form>
  );
}

export function PayPayoutForm({ payoutId }: { payoutId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(payPayout, undefined);
  if (state?.ok) return <span className="text-sm text-green-700">{state.message}</span>;
  return (
    <form action={action} className="flex flex-wrap items-start gap-2">
      <input type="hidden" name="payoutId" value={payoutId} />
      <div>
        <input name="reference" placeholder="Transfer reference" className="input !w-44 !py-1.5" aria-label="Transfer reference" />
        <FieldError msg={state?.errors?.reference ?? state?.errors?._} />
      </div>
      <button className="btn-primary !py-1.5" disabled={pending}>Mark paid</button>
    </form>
  );
}
