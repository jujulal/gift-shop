import Link from "next/link";
import { requireSeller } from "@/server/sellers";
import { sellerOrderItems, sellerStats } from "@/server/sellerOrders";
import { SellerNav } from "@/components/seller/SellerNav";
import { PageTitle, StatusBadge } from "@/components/ui";
import { formatMoney } from "@/lib/money";

export const metadata = { title: "My shop" };

export default async function SellerHome() {
  const { profile } = await requireSeller();
  const stats = sellerStats(profile.id);
  const open = sellerOrderItems(profile.id, { open: true }).slice(0, 5);
  return (
    <div>
      <PageTitle title={profile.shopName} subtitle={`${profile.city} · ${profile.phone}`}>
        <StatusBadge status={profile.status} />
      </PageTitle>
      <SellerNav active="/seller" />
      {profile.status === "PENDING" && (
        <p className="mb-6 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">Thanks for applying. Our team is checking your PAN/VAT and payout details; you can list products once approved (usually within 1 business day).</p>
      )}
      {profile.status === "APPROVED" && !profile.payoutVerifiedAt && (
        <p className="mb-6 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">You changed your payout details. For your safety, payouts are paused until our team verifies them (usually within 1 business day).</p>
      )}
      {(profile.status === "REJECTED" || profile.status === "SUSPENDED") && (
        <p className="mb-6 rounded-lg bg-red-50 p-4 text-sm text-red-800">Your shop is {profile.status.toLowerCase()}. Please contact support.</p>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          ["Open orders", String(stats.open)],
          ["Delivered", String(stats.delivered)],
          ["Held (in escrow)", formatMoney(stats.held, "NPR")],
          ["Ready to pay", formatMoney(stats.ready, "NPR")],
          ["Paid to you", formatMoney(stats.paid, "NPR")],
        ].map(([k, v]) => (
          <div key={k} className="card p-4">
            <p className="text-xs text-stone-500">{k}</p>
            <p className="mt-1 text-xl font-bold">{v}</p>
          </div>
        ))}
      </div>
      <h2 className="mb-3 mt-8 text-lg font-semibold">Upcoming deliveries</h2>
      {open.length ? (
        <ul className="card divide-y divide-stone-100">
          {open.map(({ item, order }) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
              <span>
                <span className="font-medium">{item.title}</span> × {item.quantity} → {order.recipientName}, {order.recipientCity}
              </span>
              <span className="flex items-center gap-2">
                <span className="text-stone-500">{order.deliveryDate} · {order.deliverySlot}</span>
                <StatusBadge status={item.status} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-stone-500">No open orders.</p>
      )}
      <Link href="/seller/orders" className="mt-3 inline-block text-sm font-semibold text-brand-700">All orders →</Link>
    </div>
  );
}
