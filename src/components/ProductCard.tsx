import Link from "next/link";
import type { ProductCard as Card } from "@/server/catalog";
import type { Currency } from "@/lib/money";
import { ListingBadge, Price, Stars } from "./ui";

export function ProductGrid({ products, currency }: { products: Card[]; currency: Currency }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {products.map((p) => (
        <li key={p.id} className="card overflow-hidden transition hover:shadow-md">
          <Link href={`/products/${p.slug}`} className="block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.image ?? "/placeholder.svg"} alt={p.title} className="aspect-square w-full object-cover" loading="lazy" />
            <div className="space-y-1 p-3">
              <ListingBadge type={p.listingType} />
              <h3 className="line-clamp-2 text-sm font-semibold sm:text-base">{p.title}</h3>
              <p className="truncate text-xs text-stone-500">
                {p.shopName} · {p.sellerCity}
              </p>
              <Price npr={p.priceNpr} currency={currency} className="block font-bold text-brand-700" />
              {p.ratingCount > 0 && <Stars value={p.ratingAvg} count={p.ratingCount} />}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
