import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { supportOrders, supportStats } from "@/server/support";
import { releaseDuePayouts } from "@/server/payouts";
import { SupportNav } from "@/components/SupportNav";
import { PageTitle, StatusBadge } from "@/components/ui";
import { formatMoney, isCurrency } from "@/lib/money";

export const metadata = { title: "Support desk" };

const str = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : null);
const ORDER_STATUSES = ["PENDING_PAYMENT", "PAID", "IN_PROGRESS", "DELIVERED", "COMPLETED", "CANCELLED", "REFUNDED", "PARTIALLY_REFUNDED"];
const PAYMENT_STATUSES = ["PENDING", "CAPTURED", "FAILED", "REFUNDED", "PARTIALLY_REFUNDED"];

export default async function SupportHome({ searchParams }: PageProps<"/support">) {
  const user = await requireUser(["SUPPORT", "ADMIN"], "/support");
  releaseDuePayouts();
  const sp = await searchParams;
  const filters = { q: str(sp.q), status: str(sp.status), payment: str(sp.payment), delivery: str(sp.delivery) };
  const rows = supportOrders(filters);
  const st = supportStats();
  return (
    <div>
      <PageTitle title="Support desk" subtitle="Every order with its payment and delivery status" />
      <SupportNav active="/support" isAdmin={user.role === "ADMIN"} />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {[
          ["Orders", String(st.total ?? 0), "/support"],
          ["Awaiting payment", String(st.awaitingPayment ?? 0), "/support?status=PENDING_PAYMENT"],
          ["In progress", String(st.inProgress ?? 0), "/support?status=IN_PROGRESS"],
          ["Late deliveries", String(st.late ?? 0), "/support?delivery=late"],
          ["Open complaints", `${st.openComplaints}${st.overdueComplaints ? ` (${st.overdueComplaints} overdue)` : ""}`, "/support/complaints"],
          ["Duplicate charges", String(st.duplicates), "/support?payment=DUPLICATE"],
        ].map(([k, v, href]) => (
          <Link key={k} href={href} className="card p-4 hover:shadow-md">
            <p className="text-xs text-stone-500">{k}</p>
            <p className={`mt-1 text-lg font-bold ${(k === "Late deliveries" && st.late) || (k === "Duplicate charges" && st.duplicates) ? "text-red-600" : ""}`}>{v}</p>
          </Link>
        ))}
      </div>
      <form className="mb-4 grid grid-cols-2 gap-2 md:flex md:flex-wrap">
        <input name="q" defaultValue={filters.q ?? ""} placeholder="Order #, buyer, recipient, phone" className="input col-span-2 md:!w-72" aria-label="Search orders" />
        <select name="status" defaultValue={filters.status ?? ""} className="input md:!w-auto" aria-label="Order status">
          <option value="">Any order status</option>
          {ORDER_STATUSES.map((x) => <option key={x} value={x}>{x.replace(/_/g, " ").toLowerCase()}</option>)}
        </select>
        <select name="payment" defaultValue={filters.payment ?? ""} className="input md:!w-auto" aria-label="Payment status">
          <option value="">Any payment status</option>
          {PAYMENT_STATUSES.map((x) => <option key={x} value={x}>{x.replace(/_/g, " ").toLowerCase()}</option>)}
          <option value="DUPLICATE">duplicate charge</option>
        </select>
        <button className="btn-secondary">Filter</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[800px] text-sm">
          <thead className="bg-stone-50 text-left text-stone-500">
            <tr>
              <th className="p-3">Order</th><th className="p-3">Buyer</th><th className="p-3">Recipient</th><th className="p-3">Delivery</th>
              <th className="p-3">Amount</th><th className="p-3">Payment</th><th className="p-3">Order status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rows.map((r) => (
              <tr key={r.order.id} className="hover:bg-stone-50">
                <td className="p-3"><Link href={`/support/orders/${r.order.id}`} className="font-semibold text-brand-700 hover:underline">{r.order.number}</Link><div className="text-xs text-stone-500">{r.order.createdAt.toISOString().slice(0, 10)}</div></td>
                <td className="p-3">{r.buyerName}<div className="text-xs text-stone-500">{r.buyerEmail}</div></td>
                <td className="p-3">{r.order.recipientName}<div className="text-xs text-stone-500">{r.order.recipientCity}</div></td>
                <td className="p-3">{r.order.deliveryDate}<div className="text-xs text-stone-500">{r.delivered}/{r.itemCount} delivered</div></td>
                <td className="p-3">{isCurrency(r.order.chargeCurrency) ? formatMoney(r.order.chargeAmount, r.order.chargeCurrency) : r.order.chargeAmount}<div className="text-xs text-stone-500">{formatMoney(r.order.totalNpr, "NPR")}</div></td>
                <td className="p-3">{r.paymentStatus ? <StatusBadge status={r.paymentStatus} /> : "none"}<div className="text-xs text-stone-500">{r.provider?.toLowerCase()}</div></td>
                <td className="p-3"><StatusBadge status={r.order.status} /></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7} className="p-6 text-center text-stone-500">No orders match.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
