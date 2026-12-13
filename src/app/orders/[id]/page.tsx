import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { orderDetail } from "@/server/orders";
import { confirmReceived } from "@/app/actions/buyer";
import { retryPayment } from "@/app/actions/checkout";
import { OrderTimeline } from "@/components/OrderTimeline";
import { ComplaintForm, ReviewForm } from "@/components/BuyerForms";
import { PageTitle, Stars, StatusBadge } from "@/components/ui";
import { DELIVERY_SLOTS, type DeliverySlotId } from "@/lib/config";
import { formatMoney, isCurrency } from "@/lib/money";
import { slotInBuyerTz } from "@/lib/domain/delivery";

export const metadata = { title: "Order" };

export default async function OrderPage({ params, searchParams }: PageProps<"/orders/[id]">) {
  const user = await requireUser(undefined, "/orders");
  const { id } = await params;
  const sp = await searchParams;
  const d = orderDetail(id);
  if (!d || d.order.buyerId !== user.id) notFound();
  const { order, items, events } = d;
  const reviewed = db.select().from(s.reviews).where(and(eq(s.reviews.orderId, order.id), eq(s.reviews.userId, user.id))).all();
  const slot = DELIVERY_SLOTS.find((x) => x.id === order.deliverySlot);
  const money = (n: number) => (isCurrency(order.chargeCurrency) ? formatMoney(n, order.chargeCurrency) : String(n));
  const sellers = [...new Map(items.map((i) => [i.item.sellerId, i.shopName])).entries()];

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <PageTitle title={`Order ${order.number}`} subtitle={`To ${order.recipientName}, ${order.recipientCity}`}>
          <StatusBadge status={order.status} />
        </PageTitle>
        {sp.placed && order.status !== "PENDING_PAYMENT" && <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">🎉 Payment received. We&apos;ll keep you updated until your gift is delivered.</p>}
        {sp.placed && order.status === "PENDING_PAYMENT" && <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800">We&apos;re confirming your payment. Refresh in a moment.</p>}
        {order.status === "PENDING_PAYMENT" && (
          <div className="card space-y-3 p-4">
            <p className="text-sm">This order isn&apos;t paid yet{sp.cancelled ? " (payment was cancelled or declined)" : ""}.</p>
            <form action={retryPayment} className="flex flex-wrap gap-2">
              <input type="hidden" name="orderId" value={order.id} />
              <button name="payMethod" value="CARD" className="btn-primary">Pay by card</button>
              <button name="payMethod" value="PAYPAL" className="btn-secondary">Pay with PayPal</button>
            </form>
          </div>
        )}

        <section className="card divide-y divide-stone-100">
          {items.map(({ item, shopName, shopSlug, productSlug }) => (
            <div key={item.id} className="space-y-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <Link href={`/products/${productSlug}`} className="font-semibold hover:underline">{item.title} × {item.quantity}</Link>
                  <p className="text-sm text-stone-500">from <Link href={`/shops/${shopSlug}`} className="hover:underline">{shopName}</Link></p>
                </div>
                <StatusBadge status={item.status} />
              </div>
              {item.deliveryOtp && order.status !== "PENDING_PAYMENT" && item.status !== "DELIVERED" && (
                <p className="text-sm text-stone-600">Delivery code for the recipient: <span className="font-mono font-bold">{item.deliveryOtp}</span> (share it with them; the rider may ask for it)</p>
              )}
              {item.deliveryPhotoUrl && (
                <figure>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.deliveryPhotoUrl} alt="Photo of the delivered gift" className="max-h-72 rounded-lg object-cover" />
                  <figcaption className="mt-1 text-xs text-stone-500">Delivered {item.deliveredAt?.toLocaleString("en-GB", { timeZone: "Asia/Kathmandu" })} NPT</figcaption>
                </figure>
              )}
              {item.status === "DELIVERED" &&
                (() => {
                  const mine = reviewed.find((r) => r.kind === "PRODUCT" && r.productId === item.productId);
                  return mine ? (
                    <p className="text-sm text-stone-600">Your review: <Stars value={mine.rating} /> {mine.comment}</p>
                  ) : (
                    <ReviewForm orderId={order.id} kind="PRODUCT" targetId={item.productId} label={`Review “${item.title}”`} />
                  );
                })()}
            </div>
          ))}
        </section>

        {(order.status === "DELIVERED" || order.status === "COMPLETED") && (
          <section className="space-y-3">
            {sellers
              .filter(([sid]) => items.some((i) => i.item.sellerId === sid && i.item.status === "DELIVERED") && !reviewed.some((r) => r.kind === "SELLER" && r.sellerId === sid))
              .map(([sid, name]) => (
                <ReviewForm key={sid} orderId={order.id} kind="SELLER" targetId={sid} label={`How was ${name}?`} />
              ))}
          </section>
        )}

        {order.status === "DELIVERED" && (
          <form action={confirmReceived} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <input type="hidden" name="orderId" value={order.id} />
            <p className="text-sm">Did your loved one receive the gift?</p>
            <button className="btn-primary">Yes, confirm received</button>
          </form>
        )}

        <section className="card p-5">
          <h2 className="mb-3 font-semibold">Tracking</h2>
          <OrderTimeline events={events} />
        </section>
      </div>

      <aside className="space-y-4">
        <div className="card space-y-2 p-5 text-sm">
          <h2 className="font-semibold">Delivery</h2>
          <p>{order.deliveryDate}, {slot?.label}</p>
          {order.buyerTimezone && order.buyerTimezone !== "Asia/Kathmandu" && (
            <p className="text-stone-500">Starts {slotInBuyerTz(order.deliveryDate, order.deliverySlot as DeliverySlotId, order.buyerTimezone)} your time</p>
          )}
          <p>{order.recipientAddress}, {order.recipientCity}</p>
          {order.recipientLandmark && <p className="text-stone-600">Landmark: {order.recipientLandmark}</p>}
          {order.recipientLat != null && order.recipientLng != null && (
            <p>
              <a className="text-brand-700" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${order.recipientLat}&mlon=${order.recipientLng}#map=18/${order.recipientLat}/${order.recipientLng}`}>
                📍 Map pin ({order.recipientLat.toFixed(5)}, {order.recipientLng.toFixed(5)})
              </a>
            </p>
          )}
          <p>{order.recipientPhone}</p>
          {order.giftMessage && <p className="rounded bg-brand-50 p-2 italic">“{order.giftMessage}”</p>}
        </div>
        <div className="card space-y-1 p-5 text-sm">
          <h2 className="mb-1 font-semibold">Payment</h2>
          <div className="flex justify-between"><span>Gifts</span><span>{formatMoney(order.subtotalNpr, "NPR")}</span></div>
          <div className="flex justify-between"><span>Delivery</span><span>{formatMoney(order.deliveryFeeNpr, "NPR")}</span></div>
          <div className="flex justify-between font-semibold"><span>Total paid</span><span>{money(order.chargeAmount)}</span></div>
          <p className="pt-2 text-xs text-stone-500">Held safely by us until delivery is confirmed.</p>
        </div>
        <details className="card p-5">
          <summary className="cursor-pointer font-semibold">Report a problem</summary>
          <div className="mt-3"><ComplaintForm orderId={order.id} /></div>
        </details>
      </aside>
    </div>
  );
}
