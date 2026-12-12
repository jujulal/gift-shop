import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { buyerOrders } from "@/server/orders";
import { Empty, PageTitle, StatusBadge } from "@/components/ui";
import { formatMoney, isCurrency } from "@/lib/money";

export const metadata = { title: "My orders" };

export default async function Orders() {
  const user = await requireUser(undefined, "/orders");
  const orders = buyerOrders(user.id);
  return (
    <div>
      <PageTitle title="My orders" />
      {orders.length ? (
        <ul className="card divide-y divide-stone-100">
          {orders.map((o) => (
            <li key={o.id}>
              <Link href={`/orders/${o.id}`} className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-stone-50">
                <span>
                  <span className="font-semibold">{o.number}</span>
                  <span className="block text-sm text-stone-600">To {o.recipientName}, {o.recipientCity} · {o.deliveryDate}</span>
                </span>
                <span className="flex items-center gap-3 text-sm">
                  {isCurrency(o.chargeCurrency) && formatMoney(o.chargeAmount, o.chargeCurrency)}
                  <StatusBadge status={o.status} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>No orders yet. <Link href="/products" className="font-semibold text-brand-700">Send your first gift</Link></Empty>
      )}
    </div>
  );
}
