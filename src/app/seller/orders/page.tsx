import { requireSeller } from "@/server/sellers";
import { sellerOrderItems } from "@/server/sellerOrders";
import { SellerNav } from "@/components/seller/SellerNav";
import { ItemStatusForm } from "@/components/seller/ItemStatusForm";
import { Empty, PageTitle, StatusBadge } from "@/components/ui";
import { sellerNextStatuses } from "@/lib/domain/escrow";
import { DELIVERY_SLOTS } from "@/lib/config";

export const metadata = { title: "Orders" };

export default async function SellerOrders() {
  const { profile } = await requireSeller();
  const rows = sellerOrderItems(profile.id);
  return (
    <div>
      <PageTitle title="Orders" subtitle="Deliver on the date and slot shown. A photo is required to mark an order delivered." />
      <SellerNav active="/seller/orders" />
      {!rows.length && <Empty>No paid orders yet.</Empty>}
      <ul className="space-y-4">
        {rows.map(({ item, order }) => (
          <li key={item.id} className="card space-y-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{item.title} × {item.quantity}</p>
                <p className="text-xs text-stone-500">Order {order.number}</p>
              </div>
              <StatusBadge status={item.status} />
            </div>
            <div className="grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <p className="text-xs uppercase text-stone-500">Deliver on</p>
                <p className="font-medium">{order.deliveryDate}</p>
                <p>{DELIVERY_SLOTS.find((s) => s.id === order.deliverySlot)?.label ?? order.deliverySlot}</p>
              </div>
              <div>
                <p className="text-xs uppercase text-stone-500">Recipient</p>
                <p className="font-medium">{order.recipientName}</p>
                <p><a href={`tel:${order.recipientPhone}`} className="text-brand-700">{order.recipientPhone}</a></p>
              </div>
              <div>
                <p className="text-xs uppercase text-stone-500">Address</p>
                <p>{order.recipientAddress}, {order.recipientCity}</p>
                {order.recipientLandmark && <p className="text-stone-600">Landmark: {order.recipientLandmark}</p>}
                {order.recipientLat != null && order.recipientLng != null && (
                  <a className="text-brand-700" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${order.recipientLat},${order.recipientLng}`}>Open map pin</a>
                )}
              </div>
            </div>
            {order.giftMessage && <p className="rounded-lg bg-brand-50 p-3 text-sm italic">“{order.giftMessage}”</p>}
            {item.deliveryPhotoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.deliveryPhotoUrl} alt="Delivery proof" className="h-32 rounded-lg object-cover" />
            )}
            {profile.status === "APPROVED" && <ItemStatusForm itemId={item.id} next={sellerNextStatuses(item.status)} />}
          </li>
        ))}
      </ul>
    </div>
  );
}
