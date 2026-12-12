import "server-only";
import { and, desc, eq, like, or, sql, type SQL } from "drizzle-orm";
import { db, schema as s } from "@/db";

export type SupportFilters = { q?: string | null; status?: string | null; payment?: string | null; delivery?: string | null };

/** Every order with buyer, latest payment status and an item delivery summary. */
export function supportOrders(f: SupportFilters = {}) {
  const latestPayment = sql<string | null>`(select p.status from ${s.payments} p where p.order_id = ${s.orders.id} order by p.created_at desc limit 1)`;
  const latestProvider = sql<string | null>`(select p.provider from ${s.payments} p where p.order_id = ${s.orders.id} order by p.created_at desc limit 1)`;
  const delivered = sql<number>`(select count(*) from ${s.orderItems} i where i.order_id = ${s.orders.id} and i.status = 'DELIVERED')`;
  const itemCount = sql<number>`(select count(*) from ${s.orderItems} i where i.order_id = ${s.orders.id})`;
  const where: SQL[] = [];
  if (f.status) where.push(eq(s.orders.status, f.status as typeof s.orders.$inferSelect.status));
  if (f.payment === "DUPLICATE") where.push(sql`exists (select 1 from ${s.payments} p where p.order_id = ${s.orders.id} and p.is_duplicate = 1 and p.status = 'CAPTURED')`);
  else if (f.payment) where.push(sql`${latestPayment} = ${f.payment}`);
  if (f.delivery === "late") where.push(sql`${s.orders.deliveryDate} < date('now', '+5 hours', '+45 minutes') and ${s.orders.status} in ('PAID','IN_PROGRESS')`);
  if (f.q) {
    const t = `%${f.q.trim()}%`;
    where.push(or(like(s.orders.number, t), like(s.users.email, t), like(s.users.name, t), like(s.orders.recipientName, t), like(s.orders.recipientPhone, t))!);
  }
  return db
    .select({
      order: s.orders,
      buyerName: s.users.name,
      buyerEmail: s.users.email,
      paymentStatus: latestPayment,
      provider: latestProvider,
      delivered,
      itemCount,
    })
    .from(s.orders)
    .innerJoin(s.users, eq(s.users.id, s.orders.buyerId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(s.orders.createdAt))
    .limit(200)
    .all();
}

export function supportStats() {
  const o = db
    .select({
      total: sql<number>`count(*)`,
      awaitingPayment: sql<number>`sum(case when status='PENDING_PAYMENT' then 1 else 0 end)`,
      inProgress: sql<number>`sum(case when status in ('PAID','IN_PROGRESS') then 1 else 0 end)`,
      late: sql<number>`sum(case when status in ('PAID','IN_PROGRESS') and delivery_date < date('now','+5 hours','+45 minutes') then 1 else 0 end)`,
      gmv: sql<number>`coalesce(sum(case when status not in ('PENDING_PAYMENT','CANCELLED','REFUNDED') then total_npr end),0)`,
    })
    .from(s.orders)
    .get()!;
  const c = db
    .select({
      open: sql<number>`sum(case when status in ('OPEN','IN_PROGRESS') then 1 else 0 end)`,
      overdue: sql<number>`sum(case when status in ('OPEN','IN_PROGRESS') and due_at < unixepoch() then 1 else 0 end)`,
    })
    .from(s.complaints)
    .get()!;
  const p = db
    .select({
      held: sql<number>`coalesce(sum(case when status in ('HELD','ON_HOLD') then net_npr end),0)`,
      ready: sql<number>`coalesce(sum(case when status='READY' then net_npr end),0)`,
      commission: sql<number>`coalesce(sum(case when status in ('HELD','READY','PAID','ON_HOLD') then commission_npr end),0)`,
    })
    .from(s.payouts)
    .get()!;
  const dup = db.select({ n: sql<number>`count(*)` }).from(s.payments).where(sql`${s.payments.isDuplicate} = 1 and ${s.payments.status} = 'CAPTURED'`).get()!;
  return { ...o, duplicates: dup.n ?? 0, openComplaints: c.open ?? 0, overdueComplaints: c.overdue ?? 0, ...p };
}

export function orderNotes(orderId: string) {
  return db
    .select({ note: s.supportNotes, author: s.users.name })
    .from(s.supportNotes)
    .innerJoin(s.users, eq(s.users.id, s.supportNotes.authorId))
    .where(eq(s.supportNotes.orderId, orderId))
    .orderBy(desc(s.supportNotes.createdAt))
    .all();
}

export function complaintsList() {
  return db
    .select({ c: s.complaints, userName: s.users.name, userEmail: s.users.email, orderNumber: s.orders.number })
    .from(s.complaints)
    .innerJoin(s.users, eq(s.users.id, s.complaints.userId))
    .leftJoin(s.orders, eq(s.orders.id, s.complaints.orderId))
    .orderBy(sql`case when ${s.complaints.status} in ('OPEN','IN_PROGRESS') then 0 else 1 end`, s.complaints.dueAt)
    .all();
}
