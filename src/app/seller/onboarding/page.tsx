import { requireUser } from "@/lib/auth";
import { getDeliveryAreas, getSellerProfileByUser } from "@/server/sellers";
import { SellerProfileForm } from "@/components/seller/SellerProfileForm";
import { SellerNav } from "@/components/seller/SellerNav";
import { PageTitle } from "@/components/ui";

export const metadata = { title: "Shop settings" };

export default async function Onboarding() {
  const user = await requireUser(["SELLER"], "/seller/onboarding");
  const profile = getSellerProfileByUser(user.id);
  const areas = profile ? getDeliveryAreas(profile.id) : [];
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title={profile ? "Shop settings" : "Open your shop"} subtitle={profile ? undefined : "Tell us about your shop. We review new sellers before they go live."} />
      {profile && <SellerNav active="/seller/onboarding" />}
      <SellerProfileForm
        initial={profile ? { ...profile, areas, agreed: !!profile.agreementAcceptedAt } : { phone: "" }}
      />
    </div>
  );
}
