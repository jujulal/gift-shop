import { formatMoney, convertFromNpr, type Currency } from "@/lib/money";

export function Price({ npr, currency, className = "" }: { npr: number; currency: Currency; className?: string }) {
  return (
    <span className={className}>
      {formatMoney(convertFromNpr(npr, currency), currency)}
      {currency !== "NPR" && <span className="ml-1 text-xs font-normal text-stone-500">({formatMoney(npr, "NPR")})</span>}
    </span>
  );
}

export function Stars({ value, count }: { value: number; count?: number }) {
  const full = Math.round(value);
  return (
    <span className="inline-flex items-center gap-1 text-sm" aria-label={`${value.toFixed(1)} out of 5`}>
      <span className="text-accent-400">
        {"★".repeat(full)}
        <span className="text-stone-300">{"★".repeat(5 - full)}</span>
      </span>
      {count !== undefined && <span className="text-stone-500">({count})</span>}
    </span>
  );
}

const STATUS_COLORS: Record<string, string> = {
  PENDING_PAYMENT: "bg-stone-100 text-stone-700",
  PENDING: "bg-stone-100 text-stone-700",
  PAID: "bg-blue-100 text-blue-800",
  ACCEPTED: "bg-indigo-100 text-indigo-800",
  IN_PROGRESS: "bg-indigo-100 text-indigo-800",
  OUT_FOR_DELIVERY: "bg-amber-100 text-amber-800",
  DELIVERED: "bg-green-100 text-green-800",
  COMPLETED: "bg-green-100 text-green-800",
  CAPTURED: "bg-green-100 text-green-800",
  APPROVED: "bg-green-100 text-green-800",
  HELD: "bg-amber-100 text-amber-800",
  READY: "bg-blue-100 text-blue-800",
  ON_HOLD: "bg-red-100 text-red-800",
  OPEN: "bg-red-100 text-red-800",
  RESOLVED: "bg-green-100 text-green-800",
  CANCELLED: "bg-stone-200 text-stone-600",
  REFUNDED: "bg-purple-100 text-purple-800",
  PARTIALLY_REFUNDED: "bg-purple-100 text-purple-800",
  FAILED: "bg-red-100 text-red-800",
  REJECTED: "bg-red-100 text-red-800",
  SUSPENDED: "bg-red-100 text-red-800",
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge ${STATUS_COLORS[status] ?? "bg-stone-100 text-stone-700"}`}>{status.replace(/_/g, " ").toLowerCase()}</span>;
}

export function ListingBadge({ type }: { type: "LOCAL" | "ANYWHERE" }) {
  return type === "LOCAL" ? (
    <span className="badge bg-emerald-100 text-emerald-800">Local delivery</span>
  ) : (
    <span className="badge bg-sky-100 text-sky-800">Delivers anywhere in Nepal</span>
  );
}

export function FieldError({ msg }: { msg?: string }) {
  return msg ? <p className="field-error">{msg}</p> : null;
}

export function PageTitle({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-stone-600">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="card p-10 text-center text-stone-500">{children}</div>;
}
