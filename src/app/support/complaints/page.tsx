import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { complaintsList } from "@/server/support";
import { addNote, setComplaintStatus } from "@/app/actions/support";
import { SupportNav } from "@/components/SupportNav";
import { Empty, PageTitle, StatusBadge } from "@/components/ui";
import { COMPLAINT_SLA_DAYS } from "@/lib/config";
import { daysUntil } from "@/lib/dates";

export const metadata = { title: "Complaints" };

export default async function Complaints() {
  const user = await requireUser(["SUPPORT", "ADMIN"], "/support/complaints");
  const rows = complaintsList();
  return (
    <div>
      <PageTitle title="Complaints" subtitle={`Resolve within ${COMPLAINT_SLA_DAYS} days of receipt`} />
      <SupportNav active="/support/complaints" isAdmin={user.role === "ADMIN"} />
      {!rows.length && <Empty>No complaints. 🎉</Empty>}
      <ul className="space-y-3">
        {rows.map(({ c, userName, userEmail, orderNumber }) => {
          const open = c.status === "OPEN" || c.status === "IN_PROGRESS";
          const daysLeft = daysUntil(c.dueAt);
          return (
            <li key={c.id} className="card space-y-2 p-4 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{c.subject}</p>
                  <p className="text-stone-500">{userName} · {userEmail}{orderNumber && <> · <Link className="text-brand-700" href={`/support/orders/${c.orderId}`}>{orderNumber}</Link></>}</p>
                </div>
                <div className="flex items-center gap-2">
                  {open && <span className={`badge ${daysLeft < 0 ? "bg-red-600 text-white" : daysLeft <= 3 ? "bg-amber-100 text-amber-800" : "bg-stone-100"}`}>{daysLeft < 0 ? `${-daysLeft}d overdue` : `${daysLeft}d left`}</span>}
                  <StatusBadge status={c.status} />
                </div>
              </div>
              <p className="whitespace-pre-line text-stone-700">{c.body}</p>
              <div className="flex flex-wrap gap-2">
                {(["IN_PROGRESS", "RESOLVED", "CLOSED", "OPEN"] as const).filter((x) => x !== c.status).map((x) => (
                  <form key={x} action={setComplaintStatus}>
                    <input type="hidden" name="complaintId" value={c.id} />
                    <input type="hidden" name="status" value={x} />
                    <button className="btn-secondary !px-2 !py-1 text-xs">Mark {x.replace("_", " ").toLowerCase()}</button>
                  </form>
                ))}
              </div>
              <form action={addNote} className="flex gap-2">
                <input type="hidden" name="complaintId" value={c.id} />
                {c.orderId && <input type="hidden" name="orderId" value={c.orderId} />}
                <input name="body" className="input !py-1.5" placeholder="Add an internal note" aria-label="Note" />
                <button className="btn-secondary !py-1.5">Add</button>
              </form>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
