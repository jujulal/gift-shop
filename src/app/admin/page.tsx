import { requireUser } from "@/lib/auth";
import { supportStats } from "@/server/support";
import { releaseDuePayouts } from "@/server/payouts";
import { AdminNav } from "@/components/AdminNav";
import { PageTitle } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { BRAND, COMMISSION_BPS, PAYOUT_HOLD_HOURS, COMPLAINT_SLA_DAYS, SAME_DAY_CUTOFF_HOURS } from "@/lib/config";

export const metadata = { title: "Admin" };

export default async function Admin() {
  await requireUser(["ADMIN"], "/admin");
  releaseDuePayouts();
  const st = supportStats();
  const stripe = !!process.env.STRIPE_SECRET_KEY;
  const paypal = !!process.env.PAYPAL_CLIENT_ID;
  return (
    <div>
      <PageTitle title="Admin" />
      <AdminNav active="/admin" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Gross order value", formatMoney(st.gmv, "NPR")],
          ["Platform commission", formatMoney(st.commission, "NPR")],
          ["Held in escrow", formatMoney(st.held, "NPR")],
          ["Ready to pay sellers", formatMoney(st.ready, "NPR")],
        ].map(([k, v]) => (
          <div key={k} className="card p-4"><p className="text-xs text-stone-500">{k}</p><p className="mt-1 text-xl font-bold">{v}</p></div>
        ))}
      </div>
      <section className="card mt-6 p-5 text-sm">
        <h2 className="mb-3 font-semibold">Platform settings</h2>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          <dt className="text-stone-500">Brand name</dt><dd>{BRAND.name} <span className="text-stone-400">(NEXT_PUBLIC_BRAND_NAME)</span></dd>
          <dt className="text-stone-500">Commission</dt><dd>{COMMISSION_BPS / 100}% <span className="text-stone-400">(COMMISSION_BPS)</span></dd>
          <dt className="text-stone-500">Payout hold after delivery</dt><dd>{PAYOUT_HOLD_HOURS} hours <span className="text-stone-400">(PAYOUT_HOLD_HOURS)</span></dd>
          <dt className="text-stone-500">Delivery notice</dt><dd>{SAME_DAY_CUTOFF_HOURS} hours before a slot</dd>
          <dt className="text-stone-500">Complaint SLA</dt><dd>{COMPLAINT_SLA_DAYS} days</dd>
          <dt className="text-stone-500">Card payments</dt><dd>{stripe ? (process.env.STRIPE_SECRET_KEY!.startsWith("sk_test_") ? "Stripe (test mode)" : "Stripe") : "Not configured (mock in dev)"}</dd>
          <dt className="text-stone-500">PayPal</dt><dd>{paypal ? `PayPal (${process.env.PAYPAL_ENV ?? "sandbox"})` : "Not configured (mock in dev)"}</dd>
        </dl>
        <p className="mt-3 text-xs text-stone-500">Settings come from environment variables so they are versioned with each deployment.</p>
      </section>
    </div>
  );
}
