import { OCCASIONS } from "@/lib/config";
import { getCity, getCurrency } from "@/lib/prefs";
import { listProducts, type ListFilters } from "@/server/catalog";
import { ProductGrid } from "@/components/ProductCard";
import { Empty, PageTitle } from "@/components/ui";

export const metadata = { title: "Gifts" };

const str = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : null);

export default async function Products({ searchParams }: PageProps<"/products">) {
  const sp = await searchParams;
  const [city, currency] = await Promise.all([getCity(), getCurrency()]);
  const occasion = str(sp.occasion);
  const q = str(sp.q);
  const type = str(sp.type) as ListFilters["type"];
  const sort = str(sp.sort) as ListFilters["sort"];
  const products = listProducts({
    city,
    occasion,
    q,
    type: type === "LOCAL" || type === "ANYWHERE" ? type : null,
    sort,
  });
  const occasionName = OCCASIONS.find((o) => o.slug === occasion)?.name;
  return (
    <div>
      <PageTitle
        title={q ? `Results for “${q}”` : occasionName ? `${occasionName} gifts` : "All gifts"}
        subtitle={city ? `Showing gifts that can be delivered to ${city}` : "Pick a recipient city above to see only gifts that deliver there"}
      />
      <form className="mb-6 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {q && <input type="hidden" name="q" value={q} />}
        <select name="occasion" defaultValue={occasion ?? ""} className="input sm:!w-auto" aria-label="Occasion">
          <option value="">All occasions</option>
          {OCCASIONS.map((o) => <option key={o.slug} value={o.slug}>{o.name}</option>)}
        </select>
        <select name="type" defaultValue={type ?? ""} className="input sm:!w-auto" aria-label="Delivery type">
          <option value="">Local + deliver anywhere</option>
          <option value="LOCAL">Local shops only</option>
          <option value="ANYWHERE">Deliver anywhere only</option>
        </select>
        <select name="sort" defaultValue={sort ?? ""} className="input sm:!w-auto" aria-label="Sort">
          <option value="">Newest</option>
          <option value="price_asc">Price: low to high</option>
          <option value="price_desc">Price: high to low</option>
          <option value="rating">Top rated</option>
        </select>
        <button className="btn-secondary">Apply</button>
      </form>
      {products.length ? <ProductGrid products={products} currency={currency} /> : <Empty>No gifts match these filters{city ? ` for ${city}` : ""}. Try another occasion or city.</Empty>}
    </div>
  );
}
