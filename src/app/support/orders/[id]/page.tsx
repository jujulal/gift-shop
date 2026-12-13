import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { orderDetail } from "@/server/orders";
import { orderNotes } from "@/server/support";
import { addNote, cancelItem, holdPayouts, refundDuplicate } from "@/app/actions/support";
import { OrderTimeline } from "@/components/OrderTimeline";
import { RefundForm } from "@/components/SupportForms";
import { SupportNav } from "@/components/SupportNav";
import { PageTitle, StatusBadge } from "@/components/ui";
import { DELIVERY_SLOTS } from "@/lib/config";
import { formatMoney, isCurrency } from "@/lib/money";

export const metadata = { title: "Order (support)" };

export default async function SupportOrder({ params }: PageProps<"/support/orders/[id]">) {
  const user = await requireUser(["SUPPORT", "ADMIN"], "/support");
  const { id } = await params;
  const d = orderDetail(id);
  if (!d) notFound();
  const { order, items, payments, events, payouts } = d;
  const buyer = db.select().from(s.users).where(eq(s.users.id, order.buyerId)).get()!;
  const notes = orderNotes(order.id);
  const complaints = db.select().from(s.complaints).where(eq(s.complaints.orderId, order.id)).all();
  const captured = payments.find((p) => !p.isDuplicate && (p.status === "CAPTURED" || p.status === "PARTIALLY_REFUNDED"));
  const duplicates = payments.filter((p) => p.isDuplicate && p.status === "CAPTURED");
  const money = (n: number, c: string) => (isCurrency(c) ? formatMoney(n, c) : `${n} ${c}`);

  return (
    <div>
      <PageTitle title={`Order ${order.number}`} subtitle={`Placed ${order.createdAt.toLocaleString("en-GB", { timeZone: "Asia/Kathmandu" })} NPT`}>
        <StatusBadge status={order.status} />
      </PageTitle>
      <SupportNav active="/support" isAdmin={user.role === "ADMIN"} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {duplicates.length > 0 && (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">
              The buyer was charged twice for this order. Refund the duplicate payment below.
            </p>
          )}
          <section className="card p-5">
            <h2 className="mb-3 font-semibold">Payments</h2>
            <table className="w-full text-sm">
              <thead className="text-left text-stone-500"><tr><th className="py-1">Provider</th><th>Reference</th><th>Amount</th><th>Refunded</th><th>Status</th></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className="border-t border-stone-100">
                    <td className="py-2">{p.provider}</td>
                    <td className="max-w-40 truncate font-mono text-xs" title={p.providerRef ?? ""}>{p.providerRef ?? "none"}</td>
                    <td>{money(p.amount, p.currency)}</td>
                    <td>{p.refundedAmount ? money(p.refundedAmount, p.currency) : "none"}</td>
                    <td>
                      <StatusBadge status={p.status} />
                      {p.isDuplicate && <span className="badge ml-1 bg-red-600 text-white">duplicate</span>}
                      {p.isDuplicate && p.status === "CAPTURED" && (
                        <form action={refundDuplicate} className="mt-1">
                          <input type="hidden" name="orderId" value={order.id} />
                          <input type="hidden" name="paymentId" value={p.id} />
                          <button className="btn-danger !px-2 !py-1 text-xs">Refund duplicate</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-stone-500">NPR total {formatMoney(order.totalNpr, "NPR")} at {order.fxRate} NPR per {order.chargeCurrency}.</p>
          </section>

          <section className="card divide-y divide-stone-100">
            <h2 className="p-5 pb-3 font-semibold">Items and delivery</h2>
            {items.map(({ item, shopName }) => (
              <div key={item.id} className="flex flex-wrap items-start justify-between gap-3 p-5 text-sm">
                <div className="space-y-1">
                  <p className="font-medium">{item.title} × {item.quantity}</p>
                  <p className="text-stone-500">{shopName} · {formatMoney(item.unitPriceNpr * item.quantity + item.deliveryFeeNpr, "NPR")} incl. delivery</p>
                  {item.deliveredAt && <p className="text-stone-500">Delivered {item.deliveredAt.toLocaleString("en-GB", { timeZone: "Asia/Kathmandu" })}</p>}
                  {item.deliveryPhotoUrl && (
                    <a href={item.deliveryPhotoUrl} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={item.deliveryPhotoUrl} alt="Delivery proof" className="mt-1 h-24 rounded object-cover" />
                    </a>
                  )}
                </div>
                <div className="flex flex-col items-end gap-2">
                  <StatusBadge status={item.status} />
                  {["PENDING", "ACCEPTED", "OUT_FOR_DELIVERY"].includes(item.status) && (
                    <form action={cancelItem}>
                      <input type="hidden" name="itemId" value={item.id} />
                      <button className="text-xs text-red-600 hover:underline">Cancel item</button>
                    </form>
                  )}
                </div>
              </div>
            ))}
          </section>

          <section className="card p-5">
            <h2 className="mb-3 font-semibold">Seller payouts (escrow)</h2>
            {payouts.length ? (
              <ul className="space-y-2 text-sm">
                {payouts.map(({ payout: p, shopName }) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>{shopName}: {formatMoney(p.netNpr, "NPR")} <span className="text-stone-500">(commission {formatMoney(p.commissionNpr, "NPR")})</span></span>
                    <span className="flex items-center gap-2">
                      <StatusBadge status={p.status} />
                      {p.releaseAfter && p.status === "HELD" && <span className="text-xs text-stone-500">releases {p.releaseAfter.toLocaleString("en-GB", { timeZone: "Asia/Kathmandu" })}</span>}
                      {(p.status === "HELD" || p.status === "READY") && (
                        <form action={holdPayouts}><input type="hidden" name="orderId" value={order.id} /><input type="hidden" name="sellerId" value={p.sellerId} /><input type="hidden" name="hold" value="1" /><button className="btn-secondary !px-2 !py-1 text-xs">Hold</button></form>
                      )}
                      {p.status === "ON_HOLD" && (
                        <form action={holdPayouts}><input type="hidden" name="orderId" value={order.id} /><input type="hidden" name="sellerId" value={p.sellerId} /><input type="hidden" name="hold" value="0" /><button className="btn-secondary !px-2 !py-1 text-xs">Release</button></form>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-stone-500">No payouts yet (created when payment is captured).</p>
            )}
          </section>

          {captured && (
            <section className="card p-5">
              <h2 className="mb-3 font-semibold">Refund</h2>
              <RefundForm orderId={order.id} currency={captured.currency} remaining={captured.amount - captured.refundedAmount} />
            </section>
          )}

          <section className="card p-5">
            <h2 className="mb-3 font-semibold">Timeline</h2>
            <OrderTimeline events={events} />
          </section>
        </div>

        <aside className="space-y-4">
          <div className="card space-y-1 p-5 text-sm">
            <h2 className="mb-1 font-semibold">Buyer</h2>
            <p>{buyer.name}</p>
            <p><a className="text-brand-700" href={`mailto:${buyer.email}`}>{buyer.email}</a></p>
            {buyer.country && <p className="text-stone-500">{buyer.country}{order.buyerTimezone ? ` · ${order.buyerTimezone}` : ""}</p>}
          </div>
          <div className="card space-y-1 p-5 text-sm">
            <h2 className="mb-1 font-semibold">Recipient</h2>
            <p>{order.recipientName}</p>
            <p><a className="text-brand-700" href={`tel:${order.recipientPhone}`}>{order.recipientPhone}</a></p>
            <p>{order.recipientAddress}, {order.recipientCity}</p>
            {order.recipientLandmark && <p className="text-stone-500">Landmark: {order.recipientLandmark}</p>}
          {order.recipientLat != null && order.recipientLng != null && (
            <p>
              <a className="text-brand-700" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${order.recipientLat}&mlon=${order.recipientLng}#map=18/${order.recipientLat}/${order.recipientLng}`}>
                📍 Map pin ({order.recipientLat.toFixed(5)}, {order.recipientLng.toFixed(5)})
              </a>
            </p>
          )}
            <p>{order.deliveryDate} · {DELIVERY_SLOTS.find((x) => x.id === order.deliverySlot)?.label}</p>
            {order.hideSender && <p className="badge bg-stone-100">Surprise: sender hidden</p>}
          </div>
          {complaints.length > 0 && (
            <div className="card space-y-2 p-5 text-sm">
              <h2 className="font-semibold">Complaints</h2>
              {complaints.map((c) => (
                <p key={c.id}><StatusBadge status={c.status} /> {c.subject} <span className="text-xs text-stone-500">due {c.dueAt.toISOString().slice(0, 10)}</span></p>
              ))}
              <Link href="/support/complaints" className="text-brand-700">Open complaints →</Link>
            </div>
          )}
          <div className="card space-y-3 p-5 text-sm">
            <h2 className="font-semibold">Internal notes</h2>
            <form action={addNote} className="space-y-2">
              <input type="hidden" name="orderId" value={order.id} />
              <textarea name="body" rows={3} className="input" placeholder="Called recipient, rider on the way..." aria-label="New note" />
              <button className="btn-secondary !py-1.5">Add note</button>
            </form>
            <ul className="space-y-2">
              {notes.map(({ note, author }) => (
                <li key={note.id} className="rounded-lg bg-stone-50 p-2">
                  <p className="whitespace-pre-line">{note.body}</p>
                  <p className="text-xs text-stone-500">{author} · {note.createdAt.toLocaleString("en-GB", { timeZone: "Asia/Kathmandu" })}</p>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
