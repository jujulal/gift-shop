import { desc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { setSellerStatus, verifyPayoutDetails } from "@/app/actions/admin";
import { AdminNav } from "@/components/AdminNav";
import { PageTitle, StatusBadge } from "@/components/ui";

export const metadata = { title: "Sellers" };

const needsReview = (x: { status: string; payoutVerifiedAt: Date | null }) => Number(x.status === "PENDING" || (x.status === "APPROVED" && !x.payoutVerifiedAt));

export default async function AdminSellers() {
  await requireUser(["ADMIN"], "/admin/sellers");
  const rows = db
    .select({ seller: s.sellerProfiles, email: s.users.email, owner: s.users.name })
    .from(s.sellerProfiles)
    .innerJoin(s.users, eq(s.users.id, s.sellerProfiles.userId))
    .orderBy(desc(s.sellerProfiles.createdAt))
    .all()
    .sort((a, b) => needsReview(b.seller) - needsReview(a.seller));
  return (
    <div>
      <PageTitle title="Sellers" subtitle="Check PAN/VAT and payout details before approving." />
      <AdminNav active="/admin/sellers" />
      <ul className="space-y-3">
        {rows.map(({ seller, email, owner }) => (
          <li key={seller.id} className="card flex flex-wrap items-start justify-between gap-4 p-4 text-sm">
            <div className="space-y-1">
              <p className="text-base font-semibold">{seller.shopName} <StatusBadge status={seller.status} /></p>
              <p className="text-stone-600">{owner} · {email} · {seller.phone}</p>
              <p className="text-stone-600">{seller.address}, {seller.city}</p>
              <p>PAN/VAT: <span className="font-mono">{seller.panVatNumber ?? "missing"}</span></p>
              <p>
                Payout:{" "}
                {seller.walletProvider ? `${seller.walletProvider} ${seller.walletId}` : seller.bankName ? `${seller.bankName}, ${seller.bankAccountName}, ${seller.bankAccountNumber}` : "missing"}
              </p>
              {seller.status === "APPROVED" && !seller.payoutVerifiedAt && (
                <p className="font-medium text-amber-700">Payout details changed: payouts paused until verified</p>
              )}
              <p>Agreement: {seller.agreementAcceptedAt ? `accepted ${seller.agreementAcceptedAt.toISOString().slice(0, 10)}` : "not accepted"}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {seller.status === "APPROVED" && !seller.payoutVerifiedAt && (
                <form action={verifyPayoutDetails}>
                  <input type="hidden" name="sellerId" value={seller.id} />
                  <button className="btn-primary">Verify new payout details</button>
                </form>
              )}
              {(seller.status === "PENDING" ? ["APPROVED", "REJECTED"] : seller.status === "APPROVED" ? ["SUSPENDED"] : ["APPROVED"]).map((st) => (
                <form key={st} action={setSellerStatus}>
                  <input type="hidden" name="sellerId" value={seller.id} />
                  <input type="hidden" name="status" value={st} />
                  <button className={st === "APPROVED" ? "btn-primary" : "btn-secondary"}>{st === "APPROVED" ? "Approve" : st === "REJECTED" ? "Reject" : "Suspend"}</button>
                </form>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
