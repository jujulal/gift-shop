import Link from "next/link";

export function SupportNav({ active, isAdmin }: { active: string; isAdmin: boolean }) {
  const items = [["/support", "Orders"], ["/support/complaints", "Complaints"], ...(isAdmin ? [["/admin", "Admin"]] : [])];
  return (
    <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-stone-200 text-sm">
      {items.map(([href, label]) => (
        <Link key={href} href={href} className={`shrink-0 border-b-2 px-3 py-2 ${active === href ? "border-brand-600 font-semibold text-brand-700" : "border-transparent text-stone-600 hover:text-stone-900"}`}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
