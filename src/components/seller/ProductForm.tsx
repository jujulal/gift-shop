"use client";

import { useActionState, useState } from "react";
import { saveProduct } from "@/app/actions/seller";
import type { FormState } from "@/app/actions/auth";
import { OCCASIONS } from "@/lib/config";
import { FieldError } from "../ui";

type Initial = {
  id?: string;
  title?: string;
  description?: string;
  priceNpr?: number;
  stock?: number;
  listingType?: "LOCAL" | "ANYWHERE";
  shippingFeeNpr?: number;
  occasions?: string[];
  active?: boolean;
};

export function ProductForm({ initial = {}, sellerCities }: { initial?: Initial; sellerCities: string[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveProduct, undefined);
  const [type, setType] = useState(initial.listingType ?? "LOCAL");
  const e = state?.errors ?? {};
  return (
    <form action={action} className="space-y-5">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      {e._ && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{e._}</p>}
      <div>
        <label className="label" htmlFor="title">Title</label>
        <input id="title" name="title" defaultValue={initial.title} className="input" required />
        <FieldError msg={e.title} />
      </div>
      <div>
        <label className="label" htmlFor="description">Description</label>
        <textarea id="description" name="description" defaultValue={initial.description} rows={4} className="input" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="price">Price (NPR)</label>
          <input id="price" name="price" type="number" min={1} step="1" defaultValue={initial.priceNpr ? initial.priceNpr / 100 : undefined} className="input" required />
          <FieldError msg={e.price} />
        </div>
        <div>
          <label className="label" htmlFor="stock">Stock</label>
          <input id="stock" name="stock" type="number" min={0} step="1" defaultValue={initial.stock ?? 10} className="input" required />
          <FieldError msg={e.stock} />
        </div>
      </div>
      <fieldset>
        <legend className="label">Listing type</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex items-start gap-2 rounded-lg border border-stone-300 p-3 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
            <input type="radio" name="listingType" value="LOCAL" checked={type === "LOCAL"} onChange={() => setType("LOCAL")} className="mt-1" />
            <span>
              <span className="block text-sm font-semibold">Local</span>
              <span className="text-xs text-stone-600">Fresh items you deliver yourself in: {sellerCities.join(", ") || "set your cities in shop settings"}</span>
            </span>
          </label>
          <label className="flex items-start gap-2 rounded-lg border border-stone-300 p-3 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
            <input type="radio" name="listingType" value="ANYWHERE" checked={type === "ANYWHERE"} onChange={() => setType("ANYWHERE")} className="mt-1" />
            <span>
              <span className="block text-sm font-semibold">Deliver anywhere online</span>
              <span className="text-xs text-stone-600">Shipped by courier to any city in Nepal.</span>
            </span>
          </label>
        </div>
      </fieldset>
      {type === "ANYWHERE" && (
        <div className="sm:max-w-xs">
          <label className="label" htmlFor="shippingFee">Shipping fee (NPR)</label>
          <input id="shippingFee" name="shippingFee" type="number" min={0} step="1" defaultValue={initial.shippingFeeNpr ? initial.shippingFeeNpr / 100 : 250} className="input" />
          <FieldError msg={e.shippingFee} />
        </div>
      )}
      <fieldset>
        <legend className="label">Occasions</legend>
        <div className="flex flex-wrap gap-2">
          {OCCASIONS.map((o) => (
            <label key={o.slug} className="flex items-center gap-1.5 rounded-full border border-stone-300 px-3 py-1 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
              <input type="checkbox" name="occasions" value={o.slug} defaultChecked={initial.occasions?.includes(o.slug)} />
              {o.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="images">Photos (JPG, PNG, WEBP; up to 8, 5MB each)</label>
          <input id="images" name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple className="input" />
          <FieldError msg={e.images} />
        </div>
        <div>
          <label className="label" htmlFor="video">Video (MP4 or WEBM, 1 per product, 50MB)</label>
          <input id="video" name="video" type="file" accept="video/mp4,video/webm" className="input" />
          <FieldError msg={e.video} />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={initial.active ?? true} />
        Visible to buyers
      </label>
      <button className="btn-primary w-full sm:w-auto" disabled={pending}>{pending ? "Saving..." : "Save product"}</button>
    </form>
  );
}
