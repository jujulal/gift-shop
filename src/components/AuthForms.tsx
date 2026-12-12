"use client";

import { useActionState } from "react";
import Link from "next/link";
import { login, register, type FormState } from "@/app/actions/auth";
import { FieldError } from "./ui";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(login, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      {state?.errors?._ && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.errors._}</p>}
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" required className="input" />
        <FieldError msg={state?.errors?.email} />
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className="input" />
        <FieldError msg={state?.errors?.password} />
      </div>
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Signing in..." : "Sign in"}</button>
      <p className="text-center text-sm text-stone-600">
        New here? <Link className="font-semibold text-brand-700" href={`/register${next ? `?next=${encodeURIComponent(next)}` : ""}`}>Create an account</Link>
      </p>
    </form>
  );
}

export function RegisterForm({ next, defaultType }: { next?: string; defaultType: "BUYER" | "SELLER" }) {
  const [state, action, pending] = useActionState<FormState, FormData>(register, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="label">I want to</legend>
        {[
          ["BUYER", "Send gifts"],
          ["SELLER", "Sell gifts"],
        ].map(([v, l]) => (
          <label key={v} className="flex cursor-pointer items-center gap-2 rounded-lg border border-stone-300 p-3 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
            <input type="radio" name="accountType" value={v} defaultChecked={v === defaultType} />
            <span className="text-sm font-medium">{l}</span>
          </label>
        ))}
      </fieldset>
      <div>
        <label className="label" htmlFor="name">Full name</label>
        <input id="name" name="name" autoComplete="name" required className="input" />
        <FieldError msg={state?.errors?.name} />
      </div>
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" required className="input" />
        <FieldError msg={state?.errors?.email} />
      </div>
      <div>
        <label className="label" htmlFor="country">Country you live in</label>
        <input id="country" name="country" autoComplete="country-name" placeholder="e.g. USA, Canada, Australia, Nepal" className="input" />
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required className="input" />
        <FieldError msg={state?.errors?.password} />
      </div>
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Creating account..." : "Create account"}</button>
      <p className="text-center text-sm text-stone-600">
        Already have an account? <Link className="font-semibold text-brand-700" href="/login">Sign in</Link>
      </p>
    </form>
  );
}
