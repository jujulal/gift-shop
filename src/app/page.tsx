import Link from "next/link";
import { BRAND, OCCASIONS } from "@/lib/config";
import { getCity, getCurrency } from "@/lib/prefs";
import { listProducts } from "@/server/catalog";
import { ProductGrid } from "@/components/ProductCard";

export default async function Home() {
  const [city, currency] = await Promise.all([getCity(), getCurrency()]);
  const products = listProducts({ city, limit: 8 });
  return (
    <div className="space-y-10">
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-brand-600 to-rose-400 px-6 py-10 text-white sm:px-10 sm:py-14">
        <p className="text-sm font-semibold uppercase tracking-wider text-rose-100">From anywhere in the world</p>
        <h1 className="mt-2 max-w-2xl text-3xl font-extrabold leading-tight sm:text-5xl">Send love home to your family in Nepal</h1>
        <p className="mt-4 max-w-xl text-rose-50">
          Cakes, flowers, festival hampers and handmade gifts from trusted local shops. Pay by card or PayPal. Sellers get paid only after delivery is confirmed with a photo.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/products" className="btn bg-white text-brand-700 hover:bg-rose-50">Browse gifts</Link>
          <Link href="/register?type=seller" className="btn border border-white/60 text-white hover:bg-white/10">Sell on {BRAND.name}</Link>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-xl font-bold">Shop by occasion</h2>
        <div className="flex gap-2 overflow-x-auto pb-2 sm:flex-wrap">
          {OCCASIONS.map((o) => (
            <Link key={o.slug} href={`/products?occasion=${o.slug}`} className="shrink-0 rounded-full border border-stone-300 bg-white px-4 py-2 text-sm hover:border-brand-500 hover:text-brand-700">
              {o.name}
            </Link>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-end justify-between">
          <h2 className="text-xl font-bold">{city ? `Gifts that deliver to ${city}` : "Popular gifts"}</h2>
          <Link href="/products" className="text-sm font-semibold text-brand-700">See all →</Link>
        </div>
        {!city && <p className="mb-3 text-sm text-stone-600">Tip: pick the recipient&apos;s city above to see local shops that deliver there.</p>}
        <ProductGrid products={products} currency={currency} />
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          ["🔒", "Protected payment", "Your money is held safely and released to the seller only after delivery."],
          ["📸", "Photo proof of delivery", "Every delivery comes with a photo of your loved one receiving the gift."],
          ["🕒", "Your time zone", "Choose a delivery slot in Nepal time; we show it in your local time too."],
        ].map(([icon, title, text]) => (
          <div key={title} className="card p-5">
            <p className="text-2xl">{icon}</p>
            <h3 className="mt-2 font-semibold">{title}</h3>
            <p className="mt-1 text-sm text-stone-600">{text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
