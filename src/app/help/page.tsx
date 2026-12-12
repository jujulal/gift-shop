import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { ComplaintForm } from "@/components/BuyerForms";
import { BRAND, COMPLAINT_SLA_DAYS, PAYOUT_HOLD_HOURS } from "@/lib/config";
import { PageTitle } from "@/components/ui";

export const metadata = { title: "Help" };

const FAQ = [
  ["How does payment protection work?", `You pay ${BRAND.name}, not the shop. We hold the money until the shop uploads a delivery photo, then wait ${PAYOUT_HOLD_HOURS} hours for any problem report before paying the shop.`],
  ["What's the difference between Local and Deliver anywhere?", "Local gifts (fresh cakes, flowers) are delivered by a shop in the recipient's city, so pick the city first. Deliver-anywhere gifts are shipped by courier to any city in Nepal."],
  ["Which cards and wallets work?", "Visa, Mastercard, American Express and other cards through our card processor, plus PayPal."],
  ["Something went wrong with my order", `Open the order and use “Report a problem”, or send a complaint below. We put the shop's payment on hold and respond within ${COMPLAINT_SLA_DAYS} days, usually the same day.`],
];

export default async function Help() {
  const user = await getCurrentUser();
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <PageTitle title="Help and complaints" />
      <dl className="space-y-4">
        {FAQ.map(([q, a]) => (
          <div key={q} className="card p-4">
            <dt className="font-semibold">{q}</dt>
            <dd className="mt-1 text-sm text-stone-700">{a}</dd>
          </div>
        ))}
      </dl>
      <section className="card p-5">
        <h2 className="mb-3 text-lg font-semibold">Send a complaint</h2>
        {user ? <ComplaintForm /> : <p className="text-sm">Please <Link href="/login?next=/help" className="font-semibold text-brand-700">sign in</Link> so we can link your complaint to your account.</p>}
      </section>
    </div>
  );
}
