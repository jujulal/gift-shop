import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getCart } from "@/lib/cart";
import { getCity, getCurrency } from "@/lib/prefs";
import { buildCart } from "@/server/orders";
import { upcomingDeliveryDates, availableSlots } from "@/lib/domain/delivery";
import { CheckoutForm } from "@/components/CheckoutForm";
import { PageTitle, Price } from "@/components/ui";
import { mockAllowed } from "@/server/payments";

export const metadata = { title: "Checkout" };

export default async function Checkout() {
  await requireUser(undefined, "/checkout");
  const [cart, city, currency] = await Promise.all([getCart(), getCity(), getCurrency()]);
  const view = buildCart(cart, city, currency);
  if (!view.ok || !view.quote || !city) redirect("/cart");
  const now = new Date();
  const dates = upcomingDeliveryDates(14, now).map((d) => ({ date: d, slots: availableSlots(d, now).map((s) => s.id) }));
  const testMode = mockAllowed() && (!process.env.STRIPE_SECRET_KEY || !process.env.PAYPAL_CLIENT_ID);
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <PageTitle title="Checkout" subtitle={`Sending to ${city}`} />
        <CheckoutForm city={city} dates={dates} testMode={testMode} />
      </div>
      <aside className="card h-fit space-y-3 p-5 lg:sticky lg:top-36">
        <h2 className="font-semibold">Order summary</h2>
        <ul className="space-y-2 text-sm">
          {view.lines.map((l) => (
            <li key={l.productId} className="flex justify-between gap-2">
              <span>{l.title} × {l.quantity}</span>
              <Price npr={l.unitPriceNpr * l.quantity} currency={currency} />
            </li>
          ))}
        </ul>
        <div className="space-y-1 border-t pt-3 text-sm">
          <div className="flex justify-between"><span>Delivery</span><Price npr={view.quote.deliveryFeeNpr} currency={currency} /></div>
          <div className="flex justify-between font-bold"><span>Total</span><Price npr={view.quote.totalNpr} currency={currency} /></div>
        </div>
        <p className="text-xs text-stone-500">You pay in {currency}. Your payment is held by us and released to the shop only after delivery is confirmed with a photo.</p>
      </aside>
    </div>
  );
}
