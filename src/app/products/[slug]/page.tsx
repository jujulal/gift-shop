import Link from "next/link";
import { notFound } from "next/navigation";
import { getProductBySlug } from "@/server/catalog";
import { getCity, getCurrency } from "@/lib/prefs";
import { addToCart } from "@/app/actions/cart";
import { ListingBadge, Price, Stars } from "@/components/ui";
import { OCCASIONS } from "@/lib/config";
import { isAvailableIn } from "@/lib/domain/availability";
import { productReviews } from "@/server/reviews";

export async function generateMetadata({ params }: PageProps<"/products/[slug]">) {
  const data = getProductBySlug((await params).slug);
  return { title: data?.product.title ?? "Gift" };
}

export default async function ProductPage({ params }: PageProps<"/products/[slug]">) {
  const { slug } = await params;
  const data = getProductBySlug(slug);
  if (!data || !data.product.active || data.seller.status !== "APPROVED") notFound();
  const { product, seller, media, areas } = data;
  const [city, currency] = await Promise.all([getCity(), getCurrency()]);
  const images = media.filter((m) => m.kind === "IMAGE");
  const video = media.find((m) => m.kind === "VIDEO");
  const available = isAvailableIn({ listingType: product.listingType, sellerCities: areas.map((a) => a.city) }, city);
  const reviews = productReviews(product.id);
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="space-y-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={images[0]?.url ?? "/placeholder.svg"} alt={product.title} className="aspect-square w-full rounded-2xl object-cover" />
        {(images.length > 1 || video) && (
          <div className="flex gap-2 overflow-x-auto">
            {images.slice(1).map((m) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={m.id} src={m.url} alt="" className="h-20 w-20 shrink-0 rounded-lg object-cover" />
            ))}
          </div>
        )}
        {video && <video src={video.url} controls playsInline className="w-full rounded-2xl bg-black" />}
      </div>
      <div className="space-y-5">
        <div className="space-y-2">
          <ListingBadge type={product.listingType} />
          <h1 className="text-2xl font-bold sm:text-3xl">{product.title}</h1>
          <p className="text-sm text-stone-600">
            by <Link href={`/shops/${seller.slug}`} className="font-semibold text-brand-700">{seller.shopName}</Link>, {seller.city}
            {seller.ratingCount > 0 && <> · <Stars value={seller.ratingAvg} count={seller.ratingCount} /></>}
          </p>
          {product.ratingCount > 0 && <Stars value={product.ratingAvg} count={product.ratingCount} />}
        </div>
        <Price npr={product.priceNpr} currency={currency} className="block text-3xl font-extrabold text-brand-700" />
        <div className="card space-y-1 p-4 text-sm">
          {product.listingType === "ANYWHERE" ? (
            <p>🚚 Delivers anywhere in Nepal. Shipping <Price npr={product.shippingFeeNpr} currency={currency} />.</p>
          ) : (
            <>
              <p className="font-medium">🛵 Local delivery by the shop to:</p>
              <ul className="flex flex-wrap gap-2">
                {areas.map((a) => (
                  <li key={a.id} className={`badge ${a.city === city ? "bg-emerald-200 text-emerald-900" : "bg-stone-100 text-stone-700"}`}>
                    {a.city} · <Price npr={a.feeNpr} currency={currency} className="ml-1" />
                  </li>
                ))}
              </ul>
            </>
          )}
          {city && !available && <p className="font-medium text-red-700">This shop doesn&apos;t deliver to {city}. Pick another city or browse gifts for {city}.</p>}
        </div>
        {product.stock > 0 ? (
          <form action={addToCart} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="productId" value={product.id} />
            <div>
              <label className="label" htmlFor="quantity">Quantity</label>
              <input id="quantity" name="quantity" type="number" min={1} max={Math.min(20, product.stock)} defaultValue={1} className="input !w-24" />
            </div>
            <button className="btn-secondary" disabled={!available}>Add to cart</button>
            <button className="btn-primary" name="buyNow" value="1" disabled={!available}>Send this gift</button>
          </form>
        ) : (
          <p className="font-medium text-red-700">Out of stock</p>
        )}
        <div className="prose max-w-none whitespace-pre-line text-stone-700">{product.description}</div>
        <div className="flex flex-wrap gap-2">
          {product.occasions.map((o) => (
            <Link key={o} href={`/products?occasion=${o}`} className="badge bg-brand-50 text-brand-700">{OCCASIONS.find((x) => x.slug === o)?.name ?? o}</Link>
          ))}
        </div>
        <section>
          <h2 className="mb-2 text-lg font-semibold">Reviews</h2>
          {reviews.length ? (
            <ul className="space-y-3">
              {reviews.map((r) => (
                <li key={r.id} className="card p-3 text-sm">
                  <div className="flex items-center justify-between"><Stars value={r.rating} /><span className="text-xs text-stone-500">{r.author} · {r.createdAt.toISOString().slice(0, 10)}</span></div>
                  {r.comment && <p className="mt-1">{r.comment}</p>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-stone-500">No reviews yet. Reviews come only from buyers whose gift was delivered.</p>
          )}
        </section>
      </div>
    </div>
  );
}
