import { sql } from "drizzle-orm";
import { integer, sqliteTable, text, real, index, uniqueIndex } from "drizzle-orm/sqlite-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () =>
  integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`);

export const users = sqliteTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  phone: text("phone"),
  country: text("country"),
  role: text("role", { enum: ["BUYER", "SELLER", "SUPPORT", "ADMIN"] })
    .notNull()
    .default("BUYER"),
  preferredCurrency: text("preferred_currency").notNull().default("USD"),
  createdAt: createdAt(),
});

export const sellerProfiles = sqliteTable("seller_profiles", {
  id: id(),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => users.id),
  shopName: text("shop_name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description").notNull().default(""),
  city: text("city").notNull(),
  address: text("address").notNull(),
  phone: text("phone").notNull(),
  logoUrl: text("logo_url"),
  // KYC
  panVatNumber: text("pan_vat_number"),
  bankName: text("bank_name"),
  bankAccountName: text("bank_account_name"),
  bankAccountNumber: text("bank_account_number"),
  walletProvider: text("wallet_provider", { enum: ["ESEWA", "KHALTI"] }),
  walletId: text("wallet_id"),
  agreementAcceptedAt: integer("agreement_accepted_at", { mode: "timestamp" }),
  /** Set when an admin verifies the payout details; cleared when the seller changes them. Payouts can't be paid while null. */
  payoutVerifiedAt: integer("payout_verified_at", { mode: "timestamp" }),
  status: text("status", { enum: ["PENDING", "APPROVED", "REJECTED", "SUSPENDED"] })
    .notNull()
    .default("PENDING"),
  ratingAvg: real("rating_avg").notNull().default(0),
  ratingCount: integer("rating_count").notNull().default(0),
  createdAt: createdAt(),
});

/** Cities a seller delivers LOCAL products to. */
export const deliveryAreas = sqliteTable(
  "delivery_areas",
  {
    id: id(),
    sellerId: text("seller_id")
      .notNull()
      .references(() => sellerProfiles.id, { onDelete: "cascade" }),
    city: text("city").notNull(),
    feeNpr: integer("fee_npr").notNull().default(0), // minor units
  },
  (t) => [uniqueIndex("delivery_area_seller_city").on(t.sellerId, t.city)],
);

export const products = sqliteTable(
  "products",
  {
    id: id(),
    sellerId: text("seller_id")
      .notNull()
      .references(() => sellerProfiles.id),
    title: text("title").notNull(),
    slug: text("slug").notNull().unique(),
    description: text("description").notNull().default(""),
    priceNpr: integer("price_npr").notNull(), // minor units (paisa)
    stock: integer("stock").notNull().default(0),
    listingType: text("listing_type", { enum: ["LOCAL", "ANYWHERE"] }).notNull(),
    /** For ANYWHERE products: flat shipping fee across Nepal. */
    shippingFeeNpr: integer("shipping_fee_npr").notNull().default(0),
    occasions: text("occasions", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    ratingAvg: real("rating_avg").notNull().default(0),
    ratingCount: integer("rating_count").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("products_seller").on(t.sellerId)],
);

export const productMedia = sqliteTable("product_media", {
  id: id(),
  productId: text("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: ["IMAGE", "VIDEO"] }).notNull(),
  url: text("url").notNull(),
  position: integer("position").notNull().default(0),
});

export const orders = sqliteTable(
  "orders",
  {
    id: id(),
    number: text("number").notNull().unique(), // human friendly e.g. MB-24A7F3
    buyerId: text("buyer_id")
      .notNull()
      .references(() => users.id),
    status: text("status", {
      enum: ["PENDING_PAYMENT", "PAID", "IN_PROGRESS", "DELIVERED", "COMPLETED", "CANCELLED", "REFUNDED", "PARTIALLY_REFUNDED"],
    })
      .notNull()
      .default("PENDING_PAYMENT"),
    // recipient
    recipientName: text("recipient_name").notNull(),
    recipientPhone: text("recipient_phone").notNull(),
    recipientCity: text("recipient_city").notNull(),
    recipientAddress: text("recipient_address").notNull(),
    recipientLandmark: text("recipient_landmark"),
    recipientLat: real("recipient_lat"),
    recipientLng: real("recipient_lng"),
    giftMessage: text("gift_message"),
    hideSender: integer("hide_sender", { mode: "boolean" }).notNull().default(false),
    deliveryDate: text("delivery_date").notNull(), // YYYY-MM-DD in Nepal time
    deliverySlot: text("delivery_slot").notNull(),
    buyerTimezone: text("buyer_timezone"),
    // money: NPR minor units are the source of truth; charge* is what the buyer paid
    subtotalNpr: integer("subtotal_npr").notNull(),
    deliveryFeeNpr: integer("delivery_fee_npr").notNull(),
    totalNpr: integer("total_npr").notNull(),
    chargeCurrency: text("charge_currency").notNull(),
    chargeAmount: integer("charge_amount").notNull(),
    fxRate: real("fx_rate").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("orders_buyer").on(t.buyerId)],
);

export const orderItems = sqliteTable(
  "order_items",
  {
    id: id(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: text("product_id")
      .notNull()
      .references(() => products.id),
    sellerId: text("seller_id")
      .notNull()
      .references(() => sellerProfiles.id),
    title: text("title").notNull(),
    unitPriceNpr: integer("unit_price_npr").notNull(),
    quantity: integer("quantity").notNull(),
    deliveryFeeNpr: integer("delivery_fee_npr").notNull().default(0),
    status: text("status", {
      enum: ["PENDING", "ACCEPTED", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED", "REFUNDED"],
    })
      .notNull()
      .default("PENDING"),
    deliveryOtp: text("delivery_otp"),
    deliveredAt: integer("delivered_at", { mode: "timestamp" }),
    deliveryPhotoUrl: text("delivery_photo_url"),
  },
  (t) => [index("order_items_order").on(t.orderId), index("order_items_seller").on(t.sellerId)],
);

export const payments = sqliteTable("payments", {
  id: id(),
  orderId: text("order_id")
    .notNull()
    .references(() => orders.id),
  provider: text("provider", { enum: ["STRIPE", "PAYPAL", "MOCK"] }).notNull(),
  providerRef: text("provider_ref"),
  currency: text("currency").notNull(),
  amount: integer("amount").notNull(),
  refundedAmount: integer("refunded_amount").notNull().default(0),
  /** A second capture for an order that was already paid. Must be refunded; never applied to the order. */
  isDuplicate: integer("is_duplicate", { mode: "boolean" }).notNull().default(false),
  status: text("status", { enum: ["PENDING", "CAPTURED", "FAILED", "REFUNDED", "PARTIALLY_REFUNDED"] })
    .notNull()
    .default("PENDING"),
  createdAt: createdAt(),
});

/** One payout per seller per order. Money sits in the central account until RELEASED. */
export const payouts = sqliteTable(
  "payouts",
  {
    id: id(),
    sellerId: text("seller_id")
      .notNull()
      .references(() => sellerProfiles.id),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id),
    grossNpr: integer("gross_npr").notNull(),
    commissionNpr: integer("commission_npr").notNull(),
    netNpr: integer("net_npr").notNull(),
    status: text("status", { enum: ["HELD", "READY", "ON_HOLD", "PAID", "CANCELLED"] })
      .notNull()
      .default("HELD"),
    releaseAfter: integer("release_after", { mode: "timestamp" }),
    paidAt: integer("paid_at", { mode: "timestamp" }),
    paidReference: text("paid_reference"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("payout_seller_order").on(t.sellerId, t.orderId)],
);

export const orderEvents = sqliteTable(
  "order_events",
  {
    id: id(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    actorId: text("actor_id"),
    type: text("type").notNull(), // e.g. CREATED, PAID, ITEM_ACCEPTED, DELIVERED, REFUND, NOTE
    message: text("message").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("order_events_order").on(t.orderId)],
);

export const reviews = sqliteTable(
  "reviews",
  {
    id: id(),
    kind: text("kind", { enum: ["PRODUCT", "SELLER"] }).notNull(),
    productId: text("product_id").references(() => products.id),
    sellerId: text("seller_id")
      .notNull()
      .references(() => sellerProfiles.id),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    rating: integer("rating").notNull(),
    comment: text("comment").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("review_unique").on(t.kind, t.orderId, t.userId, t.productId, t.sellerId)],
);

export const complaints = sqliteTable("complaints", {
  id: id(),
  orderId: text("order_id").references(() => orders.id),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  status: text("status", { enum: ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"] })
    .notNull()
    .default("OPEN"),
  dueAt: integer("due_at", { mode: "timestamp" }).notNull(),
  resolvedAt: integer("resolved_at", { mode: "timestamp" }),
  createdAt: createdAt(),
});

export const supportNotes = sqliteTable("support_notes", {
  id: id(),
  orderId: text("order_id").references(() => orders.id),
  complaintId: text("complaint_id").references(() => complaints.id),
  authorId: text("author_id")
    .notNull()
    .references(() => users.id),
  body: text("body").notNull(),
  createdAt: createdAt(),
});

export const auditLogs = sqliteTable("audit_logs", {
  id: id(),
  actorId: text("actor_id"),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id"),
  data: text("data", { mode: "json" }),
  createdAt: createdAt(),
});

export type User = typeof users.$inferSelect;
export type SellerProfile = typeof sellerProfiles.$inferSelect;
export type Product = typeof products.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type Payout = typeof payouts.$inferSelect;

/** Provider webhook events already handled. Makes webhook processing idempotent. */
export const webhookEvents = sqliteTable(
  "webhook_events",
  {
    id: id(),
    provider: text("provider").notNull(),
    eventId: text("event_id").notNull(),
    type: text("type").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("webhook_provider_event").on(t.provider, t.eventId)],
);
