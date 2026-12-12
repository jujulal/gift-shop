"use client";

import { useActionState, useState } from "react";
import { saveSellerProfile } from "@/app/actions/seller";
import type { FormState } from "@/app/actions/auth";
import { CITIES } from "@/lib/config";
import { FieldError } from "../ui";

type Initial = {
  shopName?: string;
  description?: string;
  city?: string;
  address?: string;
  phone?: string;
  panVatNumber?: string | null;
  bankName?: string | null;
  bankAccountName?: string | null;
  bankAccountNumber?: string | null;
  walletProvider?: "ESEWA" | "KHALTI" | null;
  walletId?: string | null;
  areas?: { city: string; feeNpr: number }[];
  agreed?: boolean;
};

export function SellerProfileForm({ initial = {} }: { initial?: Initial }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveSellerProfile, undefined);
  const [method, setMethod] = useState<string>(initial.walletProvider ?? "BANK");
  const e = state?.errors ?? {};
  const area = (c: string) => initial.areas?.find((a) => a.city === c);
  return (
    <form action={action} className="space-y-6">
      {e._ && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{e._}</p>}
      <section className="card space-y-4 p-5">
        <h2 className="font-semibold">Shop details</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="shopName">Shop name</label>
            <input id="shopName" name="shopName" defaultValue={initial.shopName} className="input" required />
            <FieldError msg={e.shopName} />
          </div>
          <div>
            <label className="label" htmlFor="phone">Mobile number</label>
            <input id="phone" name="phone" defaultValue={initial.phone} placeholder="98XXXXXXXX" inputMode="tel" className="input" required />
            <FieldError msg={e.phone} />
          </div>
          <div>
            <label className="label" htmlFor="city">City</label>
            <select id="city" name="city" defaultValue={initial.city ?? ""} className="input" required>
              <option value="" disabled>Choose...</option>
              {CITIES.map((c) => <option key={c}>{c}</option>)}
            </select>
            <FieldError msg={e.city} />
          </div>
          <div>
            <label className="label" htmlFor="address">Shop address</label>
            <input id="address" name="address" defaultValue={initial.address} className="input" required />
            <FieldError msg={e.address} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="description">About your shop</label>
          <textarea id="description" name="description" defaultValue={initial.description} rows={3} className="input" />
        </div>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-semibold">Where do you deliver local products?</h2>
        <p className="text-sm text-stone-600">Tick each city and set your delivery fee in rupees. Products marked &quot;Deliver anywhere&quot; use their own shipping fee.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {CITIES.map((c) => (
            <div key={c} className="flex items-center gap-3 rounded-lg border border-stone-200 p-2">
              <label className="flex flex-1 items-center gap-2 text-sm">
                <input type="checkbox" name={`area_${c}`} defaultChecked={!!area(c)} />
                {c}
              </label>
              <span className="text-xs text-stone-500">Rs</span>
              <input name={`fee_${c}`} type="number" min={0} step="1" defaultValue={area(c) ? area(c)!.feeNpr / 100 : 150} className="input !w-24 !py-1" aria-label={`Delivery fee for ${c}`} />
            </div>
          ))}
        </div>
        <FieldError msg={e.areas} />
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="font-semibold">Tax and payouts</h2>
        <div>
          <label className="label" htmlFor="panVatNumber">PAN / VAT number</label>
          <input id="panVatNumber" name="panVatNumber" defaultValue={initial.panVatNumber ?? ""} inputMode="numeric" maxLength={9} className="input sm:max-w-xs" required />
          <FieldError msg={e.panVatNumber} />
        </div>
        <fieldset>
          <legend className="label">Get paid by</legend>
          <div className="flex flex-wrap gap-2">
            {[["BANK", "Bank transfer"], ["ESEWA", "eSewa"], ["KHALTI", "Khalti"]].map(([v, l]) => (
              <label key={v} className="flex items-center gap-2 rounded-lg border border-stone-300 px-3 py-2 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                <input type="radio" name="payoutMethod" value={v} checked={method === v} onChange={() => setMethod(v)} />
                {l}
              </label>
            ))}
          </div>
        </fieldset>
        {method === "BANK" ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="bankName">Bank</label>
              <input id="bankName" name="bankName" defaultValue={initial.bankName ?? ""} className="input" />
              <FieldError msg={e.bankName} />
            </div>
            <div>
              <label className="label" htmlFor="bankAccountName">Account name</label>
              <input id="bankAccountName" name="bankAccountName" defaultValue={initial.bankAccountName ?? ""} className="input" />
              <FieldError msg={e.bankAccountName} />
            </div>
            <div>
              <label className="label" htmlFor="bankAccountNumber">Account number</label>
              <input id="bankAccountNumber" name="bankAccountNumber" defaultValue={initial.bankAccountNumber ?? ""} className="input" />
              <FieldError msg={e.bankAccountNumber} />
            </div>
          </div>
        ) : (
          <div className="sm:max-w-xs">
            <label className="label" htmlFor="walletId">{method === "ESEWA" ? "eSewa" : "Khalti"} ID (mobile)</label>
            <input id="walletId" name="walletId" defaultValue={initial.walletId ?? ""} className="input" />
            <FieldError msg={e.walletId} />
          </div>
        )}
      </section>

      <section className="card p-5">
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="agreement" defaultChecked={initial.agreed} className="mt-1" />
          <span>
            I accept the seller agreement: I will deliver orders on the chosen date and slot, upload a delivery photo, and I understand payment is released after delivery, minus the platform commission.
          </span>
        </label>
        <FieldError msg={e.agreement} />
      </section>

      <button className="btn-primary w-full sm:w-auto" disabled={pending}>{pending ? "Saving..." : "Save shop"}</button>
    </form>
  );
}
