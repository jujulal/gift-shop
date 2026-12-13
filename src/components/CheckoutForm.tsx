"use client";

import { useActionState, useMemo, useState, useSyncExternalStore } from "react";
import { placeOrder } from "@/app/actions/checkout";
import type { FormState } from "@/app/actions/auth";
import { DELIVERY_SLOTS } from "@/lib/config";
import { slotInBuyerTz } from "@/lib/domain/delivery";
import { FieldError } from "./ui";
import { MapPicker } from "./MapPicker";
import { inNepal, parseMapText } from "@/lib/geo";

export function CheckoutForm({ city, dates, testMode }: { city: string; dates: { date: string; slots: string[] }[]; testMode: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(placeOrder, undefined);
  const [date, setDate] = useState(dates[0]?.date ?? "");
  const slots = useMemo(() => dates.find((d) => d.date === date)?.slots ?? [], [dates, date]);
  const [chosenSlot, setSlot] = useState("");
  const slot = slots.includes(chosenSlot) ? chosenSlot : (slots[0] ?? "");
  const tz = useSyncExternalStore(
    () => () => {},
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => "",
  );
  const [pin, setPin] = useState<{ lat: string; lng: string }>({ lat: "", lng: "" });
  const e = state?.errors ?? {};
  const latNum = Number(pin.lat);
  const lngNum = Number(pin.lng);
  const pinValue = pin.lat && pin.lng && inNepal(latNum, lngNum) ? { lat: latNum, lng: lngNum } : null;

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="recipientCity" value={city} />
      <input type="hidden" name="buyerTimezone" value={tz} />
      {e._ && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{e._}</p>}

      <section className="card space-y-4 p-5">
        <h2 className="font-semibold">Who is receiving the gift?</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="recipientName">Recipient name</label>
            <input id="recipientName" name="recipientName" className="input" required />
            <FieldError msg={e.recipientName} />
          </div>
          <div>
            <label className="label" htmlFor="recipientPhone">Recipient mobile (Nepal)</label>
            <input id="recipientPhone" name="recipientPhone" inputMode="tel" placeholder="98XXXXXXXX" className="input" required />
            <FieldError msg={e.recipientPhone} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="recipientAddress">Address in {city} (tole, street, house)</label>
          <input id="recipientAddress" name="recipientAddress" className="input" required />
          <FieldError msg={e.recipientAddress} />
        </div>
        <div>
          <label className="label" htmlFor="recipientLandmark">Nearby landmark (helps the rider)</label>
          <input id="recipientLandmark" name="recipientLandmark" placeholder="e.g. behind Bhatbhateni, opposite the temple" className="input" />
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <p className="label !mb-0">Delivery pin (optional, helps the rider find the house)</p>
            <div className="flex gap-2">
              <PastePin onPin={(p) => setPin({ lat: String(p.lat), lng: String(p.lng) })} />
              {pinValue && (
                <button type="button" className="btn-secondary !py-1.5" onClick={() => setPin({ lat: "", lng: "" })}>Clear pin</button>
              )}
            </div>
          </div>
          <MapPicker city={city} pin={pinValue} onPin={(p) => setPin({ lat: String(p.lat), lng: String(p.lng) })} />
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label" htmlFor="recipientLat">Latitude</label>
              <input id="recipientLat" name="recipientLat" value={pin.lat} onChange={(ev) => setPin({ ...pin, lat: ev.target.value })} inputMode="decimal" className="input" />
              <FieldError msg={e.recipientLat} />
            </div>
            <div>
              <label className="label" htmlFor="recipientLng">Longitude</label>
              <input id="recipientLng" name="recipientLng" value={pin.lng} onChange={(ev) => setPin({ ...pin, lng: ev.target.value })} inputMode="decimal" className="input" />
              <FieldError msg={e.recipientLng} />
            </div>
          </div>
        </div>
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="font-semibold">When should it arrive?</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="deliveryDate">Delivery date (Nepal)</label>
            <select id="deliveryDate" name="deliveryDate" value={date} onChange={(ev) => setDate(ev.target.value)} className="input">
              {dates.map((d) => (
                <option key={d.date} value={d.date}>
                  {new Date(`${d.date}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })}
                </option>
              ))}
            </select>
            <FieldError msg={e.deliveryDate} />
          </div>
          <fieldset>
            <legend className="label">Time slot (Nepal time)</legend>
            <div className="space-y-2">
              {DELIVERY_SLOTS.filter((s) => slots.includes(s.id)).map((s) => (
                <label key={s.id} className="flex items-center gap-2 rounded-lg border border-stone-300 p-2 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                  <input type="radio" name="deliverySlot" value={s.id} checked={slot === s.id} onChange={() => setSlot(s.id)} />
                  <span>
                    {s.label}
                    {tz && tz !== "Asia/Kathmandu" && <span className="block text-xs text-stone-500">Starts {slotInBuyerTz(date, s.id, tz)} your time</span>}
                  </span>
                </label>
              ))}
            </div>
            <FieldError msg={e.deliverySlot} />
          </fieldset>
        </div>
        <p className="text-xs text-stone-500">Shops need at least 4 hours&apos; notice before a slot starts.</p>
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="font-semibold">Gift message</h2>
        <textarea name="giftMessage" rows={3} maxLength={500} placeholder="Happy Dashain Aama! Missing you from Toronto..." className="input" />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="hideSender" /> Keep it a surprise (don&apos;t tell the recipient who sent it)
        </label>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-semibold">Payment</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex items-center gap-2 rounded-lg border border-stone-300 p-3 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
            <input type="radio" name="payMethod" value="CARD" defaultChecked /> 💳 Credit or debit card
          </label>
          <label className="flex items-center gap-2 rounded-lg border border-stone-300 p-3 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
            <input type="radio" name="payMethod" value="PAYPAL" /> 🅿️ PayPal
          </label>
        </div>
        {testMode && <p className="text-xs text-amber-700">Test mode: payments without configured keys use a simulated checkout page.</p>}
      </section>

      <button className="btn-primary w-full text-base" disabled={pending || !slot}>{pending ? "Starting payment..." : "Continue to payment"}</button>
    </form>
  );
}

/** Lets the buyer paste a Google Maps link or "lat, lng" the family shared on WhatsApp/Viber. */
function PastePin({ onPin }: { onPin: (p: { lat: number; lng: number }) => void }) {
  return (
    <button
      type="button"
      className="btn-secondary !py-1.5"
      onClick={() => {
        const p = parseMapText(window.prompt("Paste a Google Maps link or coordinates (lat, lng)") ?? "");
        if (p) onPin(p);
      }}
    >
      Paste map link
    </button>
  );
}
