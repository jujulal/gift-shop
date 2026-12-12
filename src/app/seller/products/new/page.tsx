import { getDeliveryAreas, requireSeller } from "@/server/sellers";
import { ProductForm } from "@/components/seller/ProductForm";
import { PageTitle } from "@/components/ui";

export const metadata = { title: "Add product" };

export default async function NewProduct() {
  const { profile } = await requireSeller({ approved: true });
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title="Add a product" />
      <div className="card p-5">
        <ProductForm sellerCities={getDeliveryAreas(profile.id).map((a) => a.city)} />
      </div>
    </div>
  );
}
