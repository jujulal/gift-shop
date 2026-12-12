import { db, schema as s } from "@/db";

let n = 0;
/** Minimal seller + LOCAL product + paid order with one item and a HELD payout. */
export function makePaidOrder(opts: { otp?: string } = {}) {
  n++;
  const buyer = db.insert(s.users).values({ email: `b${n}@t.test`, name: "Buyer", passwordHash: "x" }).returning().get();
  const sellerUser = db.insert(s.users).values({ email: `s${n}@t.test`, name: "Seller", passwordHash: "x", role: "SELLER" }).returning().get();
  const seller = db
    .insert(s.sellerProfiles)
    .values({ userId: sellerUser.id, shopName: `Shop ${n}`, slug: `shop-${n}`, city: "Kathmandu", address: "Addr", phone: "+9779800000000", status: "APPROVED", payoutVerifiedAt: new Date() })
    .returning()
    .get();
  db.insert(s.deliveryAreas).values({ sellerId: seller.id, city: "Kathmandu", feeNpr: 15000 }).run();
  const product = db
    .insert(s.products)
    .values({ sellerId: seller.id, title: "Cake", slug: `cake-${n}`, priceNpr: 100000, stock: 5, listingType: "LOCAL" })
    .returning()
    .get();
  const order = db
    .insert(s.orders)
    .values({
      number: `T-${n}`,
      buyerId: buyer.id,
      status: "PAID",
      recipientName: "Aama",
      recipientPhone: "+9779812345678",
      recipientCity: "Kathmandu",
      recipientAddress: "Baneshwor",
      deliveryDate: "2026-12-20",
      deliverySlot: "morning",
      subtotalNpr: 100000,
      deliveryFeeNpr: 15000,
      totalNpr: 115000,
      chargeCurrency: "USD",
      chargeAmount: 840,
      fxRate: 137,
    })
    .returning()
    .get();
  const item = db
    .insert(s.orderItems)
    .values({ orderId: order.id, productId: product.id, sellerId: seller.id, title: "Cake", unitPriceNpr: 100000, quantity: 1, deliveryFeeNpr: 15000, deliveryOtp: opts.otp ?? null })
    .returning()
    .get();
  const payout = db
    .insert(s.payouts)
    .values({ sellerId: seller.id, orderId: order.id, grossNpr: 115000, commissionNpr: 11500, netNpr: 103500 })
    .returning()
    .get();
  return { buyer, sellerUser, seller, product, order, item, payout };
}
