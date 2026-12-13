import { desc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { releaseDuePayouts } from "@/server/payouts";
import { AdminNav } from "@/components/AdminNav";
import { PayPayoutForm } from "@/components/SupportForms";
import { PageTitle, StatusBadge } from "@/components/ui";
import { formatMoney } from "@/lib/money";

export const metadata = { title: "Payouts" };

export default async function AdminPayouts() {
  await requireUser(["ADMIN"], "/admin/payouts");
  releaseDuePayouts();
  const rows = db
    .select({ payout: s.payouts, seller: s.sellerProfiles, orderNumber: s.orders.number })
    .from(s.payouts)
    .innerJoin(s.sellerProfiles, eq(s.sellerProfiles.id, s.payouts.sellerId))
    .innerJoin(s.orders, eq(s.orders.id, s.payouts.orderId))
    .orderBy(desc(s.payouts.createdAt))
    .all();
  const order = { READY: 0, ON_HOLD: 1, HELD: 2, PAID: 3, CANCELLED: 4 } as const;
  rows.sort((a, b) => order[a.payout.status] - order[b.payout.status]);
  return (
    <div>
      <PageTitle title="Seller payouts" subtitle="Pay READY payouts by bank or wallet transfer, then record the reference." />
      <AdminNav active="/admin/payouts" />
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-stone-50 text-left text-stone-500">
            <tr><th className="p-3">Seller</th><th className="p-3">Order</th><th className="p-3">Net</th><th className="p-3">Pay to</th><th className="p-3">Status</th><th className="p-3">Action</th></tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rows.map(({ payout: p, seller, orderNumber }) => (
              <tr key={p.id}>
                <td className="p-3 font-medium">{seller.shopName}</td>
                <td className="p-3">{orderNumber}</td>
                <td className="p-3 font-semibold">{formatMoney(p.netNpr, "NPR")}</td>
                <td className="p-3 text-xs">{seller.walletProvider ? `${seller.walletProvider} ${seller.walletId}` : `${seller.bankName ?? ""} ${seller.bankAccountNumber ?? ""}`}</td>
                <td className="p-3"><StatusBadge status={p.status} /></td>
                <td className="p-3">{p.status === "READY" && !seller.payoutVerifiedAt ? <span className="text-xs font-medium text-amber-700">Payout details changed: verify in Sellers first</span> : p.status === "READY" ? <PayPayoutForm payoutId={p.id} /> : <span className="text-xs text-stone-500">{p.paidReference ?? ""}</span>}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={6} className="p-6 text-center text-stone-500">No payouts yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
