import Link from "next/link";

export function AdminNav({ active }: { active: string }) {
  const items = [
    ["/admin", "Overview"],
    ["/admin/sellers", "Sellers"],
    ["/admin/payouts", "Payouts"],
    ["/support", "Support desk"],
  ];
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
