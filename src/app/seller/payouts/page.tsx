import { requireSeller } from "@/server/sellers";
import { sellerPayouts } from "@/server/sellerOrders";
import { SellerNav } from "@/components/seller/SellerNav";
import { Empty, PageTitle, StatusBadge } from "@/components/ui";
import { formatMoney } from "@/lib/money";

export const metadata = { title: "Payouts" };

export default async function Payouts() {
  const { profile } = await requireSeller();
  const rows = sellerPayouts(profile.id);
  return (
    <div>
      <PageTitle title="Payouts" subtitle="Payment for each order is held safely and becomes ready 48 hours after delivery." />
      <SellerNav active="/seller/payouts" />
      {rows.length ? (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-stone-50 text-left text-stone-500">
              <tr><th className="p-3">Order</th><th className="p-3">Gross</th><th className="p-3">Commission</th><th className="p-3">You get</th><th className="p-3">Status</th><th className="p-3">Reference</th></tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {rows.map(({ payout: p, orderNumber }) => (
                <tr key={p.id}>
                  <td className="p-3">{orderNumber}</td>
                  <td className="p-3">{formatMoney(p.grossNpr, "NPR")}</td>
                  <td className="p-3">−{formatMoney(p.commissionNpr, "NPR")}</td>
                  <td className="p-3 font-semibold">{formatMoney(p.netNpr, "NPR")}</td>
                  <td className="p-3"><StatusBadge status={p.status} /></td>
                  <td className="p-3 text-stone-500">{p.paidReference ?? (p.releaseAfter ? `ready after ${p.releaseAfter.toLocaleString("en-GB", { timeZone: "Asia/Kathmandu" })}` : "")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No payouts yet.</Empty>
      )}
    </div>
  );
}
