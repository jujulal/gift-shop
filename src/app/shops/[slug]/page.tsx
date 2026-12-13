import { notFound } from "next/navigation";
import { getShopBySlug, listProducts } from "@/server/catalog";
import { getCurrency } from "@/lib/prefs";
import { sellerReviews } from "@/server/reviews";
import { ProductGrid } from "@/components/ProductCard";
import { PageTitle, Stars } from "@/components/ui";

export default async function ShopPage({ params }: PageProps<"/shops/[slug]">) {
  const data = getShopBySlug((await params).slug);
  if (!data || data.seller.status !== "APPROVED") notFound();
  const { seller, areas } = data;
  const currency = await getCurrency();
  const products = listProducts({ sellerId: seller.id });
  const reviews = sellerReviews(seller.id);
  return (
    <div className="space-y-6">
      <PageTitle title={seller.shopName} subtitle={`${seller.city} · Delivers to ${areas.map((a) => a.city).join(", ")}`}>
        {seller.ratingCount > 0 && <Stars value={seller.ratingAvg} count={seller.ratingCount} />}
      </PageTitle>
      {seller.description && <p className="text-stone-700">{seller.description}</p>}
      <ProductGrid products={products} currency={currency} />
      <section>
        <h2 className="mb-2 text-lg font-semibold">Seller reviews</h2>
        {reviews.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {reviews.map((r) => (
              <li key={r.id} className="card p-3 text-sm">
                <div className="flex justify-between"><Stars value={r.rating} /><span className="text-xs text-stone-500">{r.author}</span></div>
                {r.comment && <p className="mt-1">{r.comment}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-stone-500">No reviews yet.</p>
        )}
      </section>
    </div>
  );
}
