import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { completeMockPayment } from "@/app/actions/checkout";
import { mockAllowed } from "@/server/payments";
import { formatMoney, isCurrency } from "@/lib/money";

export const metadata = { title: "Test payment" };

export default async function MockPay({ params }: PageProps<"/pay/mock/[paymentId]">) {
  if (!mockAllowed()) notFound();
  const user = await requireUser();
  const { paymentId } = await params;
  const payment = db.select().from(s.payments).where(eq(s.payments.id, paymentId)).get();
  if (!payment) notFound();
  const order = db.select().from(s.orders).where(eq(s.orders.id, payment.orderId)).get()!;
  if (order.buyerId !== user.id) notFound();
  return (
    <div className="mx-auto max-w-md">
      <div className="card space-y-4 p-6">
        <p className="badge bg-amber-100 text-amber-800">Test payment page (no real money)</p>
        <h1 className="text-xl font-bold">Pay {isCurrency(payment.currency) ? formatMoney(payment.amount, payment.currency) : payment.amount}</h1>
        <p className="text-sm text-stone-600">Order {order.number}. Configure Stripe or PayPal keys to use the real checkout.</p>
        {payment.status !== "PENDING" ? (
          <p className="text-sm">This payment is already {payment.status.toLowerCase()}.</p>
        ) : (
          <form action={completeMockPayment} className="flex flex-col gap-2">
            <input type="hidden" name="paymentId" value={payment.id} />
            <button name="outcome" value="success" className="btn-primary">Simulate successful payment</button>
            <button name="outcome" value="fail" className="btn-secondary">Simulate declined card</button>
          </form>
        )}
      </div>
    </div>
  );
}
