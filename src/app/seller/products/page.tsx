import Link from "next/link";
import { requireSeller, sellerProducts } from "@/server/sellers";
import { toggleProduct } from "@/app/actions/seller";
import { SellerNav } from "@/components/seller/SellerNav";
import { Empty, ListingBadge, PageTitle } from "@/components/ui";
import { formatMoney } from "@/lib/money";

export const metadata = { title: "Products" };

export default async function SellerProducts() {
  const { profile } = await requireSeller();
  const products = sellerProducts(profile.id);
  const approved = profile.status === "APPROVED";
  return (
    <div>
      <PageTitle title="Products">
        {approved && <Link href="/seller/products/new" className="btn-primary">+ Add product</Link>}
      </PageTitle>
      <SellerNav active="/seller/products" />
      {!approved && <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">You can add products once your shop is approved.</p>}
      {products.length ? (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-stone-50 text-left text-stone-500">
              <tr><th className="p-3">Product</th><th className="p-3">Type</th><th className="p-3">Price</th><th className="p-3">Stock</th><th className="p-3">Status</th><th /></tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {products.map((p) => (
                <tr key={p.id}>
                  <td className="p-3 font-medium"><Link href={`/seller/products/${p.id}`} className="hover:underline">{p.title}</Link></td>
                  <td className="p-3"><ListingBadge type={p.listingType} /></td>
                  <td className="p-3">{formatMoney(p.priceNpr, "NPR")}</td>
                  <td className="p-3">{p.stock}</td>
                  <td className="p-3">
                    <form action={toggleProduct}>
                      <input type="hidden" name="id" value={p.id} />
                      <button className={`badge ${p.active ? "bg-green-100 text-green-800" : "bg-stone-200 text-stone-600"}`} title="Toggle visibility">{p.active ? "visible" : "hidden"}</button>
                    </form>
                  </td>
                  <td className="p-3 text-right"><Link href={`/seller/products/${p.id}`} className="text-brand-700">Edit</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No products yet.</Empty>
      )}
    </div>
  );
}
