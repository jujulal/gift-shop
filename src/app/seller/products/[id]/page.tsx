import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { getDeliveryAreas, requireSeller, sellerOwnedProduct } from "@/server/sellers";
import { deleteMedia, makeCoverImage } from "@/app/actions/seller";
import { ProductForm } from "@/components/seller/ProductForm";
import { PageTitle } from "@/components/ui";

export const metadata = { title: "Edit product" };

export default async function EditProduct({ params, searchParams }: PageProps<"/seller/products/[id]">) {
  const { id } = await params;
  const { saved } = await searchParams;
  const { profile } = await requireSeller({ approved: true });
  const product = sellerOwnedProduct(profile.id, id);
  if (!product) notFound();
  const media = db.select().from(s.productMedia).where(eq(s.productMedia.productId, id)).orderBy(asc(s.productMedia.position)).all();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageTitle title="Edit product">
        <Link href={`/products/${product.slug}`} className="btn-secondary">View in store</Link>
      </PageTitle>
      {saved && <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">Saved.</p>}
      <section className="card p-5">
        <h2 className="mb-3 font-semibold">Photos and video</h2>
        {media.length ? (
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {media.map((m, i) => (
              <li key={m.id} className="space-y-1">
                {m.kind === "IMAGE" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.url} alt="" className="aspect-square w-full rounded-lg object-cover" />
                ) : (
                  <video src={m.url} className="aspect-square w-full rounded-lg bg-black object-cover" muted />
                )}
                <div className="flex gap-1 text-xs">
                  {i === 0 && m.kind === "IMAGE" ? (
                    <span className="badge bg-brand-100 text-brand-700">Cover</span>
                  ) : (
                    m.kind === "IMAGE" && (
                      <form action={makeCoverImage}>
                        <input type="hidden" name="mediaId" value={m.id} />
                        <input type="hidden" name="productId" value={id} />
                        <button className="text-brand-700 hover:underline">Make cover</button>
                      </form>
                    )
                  )}
                  <form action={deleteMedia} className="ml-auto">
                    <input type="hidden" name="mediaId" value={m.id} />
                    <button className="text-red-600 hover:underline">Remove</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-stone-500">No media yet.</p>
        )}
      </section>
      <section className="card p-5">
        <ProductForm initial={product} sellerCities={getDeliveryAreas(profile.id).map((a) => a.city)} />
      </section>
    </div>
  );
}
