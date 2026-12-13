import Link from "next/link";
import { getCart } from "@/lib/cart";
import { getCity, getCurrency } from "@/lib/prefs";
import { buildCart } from "@/server/orders";
import { updateCartLine } from "@/app/actions/cart";
import { Empty, PageTitle, Price } from "@/components/ui";

export const metadata = { title: "Cart" };

export default async function CartPage() {
  const [cart, city, currency] = await Promise.all([getCart(), getCity(), getCurrency()]);
  const view = buildCart(cart, city, currency);
  if (!view.lines.length)
    return (
      <div>
        <PageTitle title="Your cart" />
        <Empty>
          Your cart is empty. <Link href="/products" className="font-semibold text-brand-700">Browse gifts</Link>
        </Empty>
      </div>
    );
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <PageTitle title="Your cart" subtitle={city ? `Delivering to ${city}` : undefined} />
        {!city && <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Choose the recipient&apos;s city at the top of the page to check delivery and fees.</p>}
        <ul className="card divide-y divide-stone-100">
          {view.lines.map((l) => (
            <li key={l.productId} className="flex gap-3 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={l.image ?? "/placeholder.svg"} alt="" className="h-20 w-20 shrink-0 rounded-lg object-cover" />
              <div className="flex-1 space-y-1 text-sm">
                <Link href={`/products/${l.slug}`} className="font-semibold hover:underline">{l.title}</Link>
                <p className="text-stone-500">{l.shopName}</p>
                <Price npr={l.unitPriceNpr} currency={currency} className="font-semibold" />
                {l.problem && <p className="font-medium text-red-700">{l.problem}</p>}
              </div>
              <form action={updateCartLine} className="flex flex-col items-end gap-2">
                <input type="hidden" name="productId" value={l.productId} />
                <input name="quantity" type="number" min={0} max={20} defaultValue={l.quantity} className="input !w-20 !py-1" aria-label={`Quantity of ${l.title}`} />
                <div className="flex gap-2 text-xs">
                  <button className="text-brand-700">Update</button>
                  <button name="quantity" value="0" className="text-red-600">Remove</button>
                </div>
              </form>
            </li>
          ))}
        </ul>
      </div>
      <aside className="card h-fit space-y-3 p-5 lg:sticky lg:top-36">
        <h2 className="font-semibold">Summary</h2>
        {view.quote ? (
          <>
            <Row label="Gifts"><Price npr={view.quote.subtotalNpr} currency={currency} /></Row>
            <Row label="Delivery"><Price npr={view.quote.deliveryFeeNpr} currency={currency} /></Row>
            <div className="border-t pt-3"><Row label="Total"><Price npr={view.quote.totalNpr} currency={currency} className="text-lg font-bold" /></Row></div>
          </>
        ) : (
          <p className="text-sm text-stone-500">Pick a delivery city to see the total.</p>
        )}
        {view.ok ? <Link href="/checkout" className="btn-primary w-full">Checkout</Link> : <button className="btn-primary w-full" disabled>Checkout</button>}
      </aside>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex items-center justify-between text-sm"><span className="text-stone-600">{label}</span>{children}</div>;
}
