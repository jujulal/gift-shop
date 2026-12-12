import type { schema } from "@/db";

export function OrderTimeline({ events }: { events: (typeof schema.orderEvents.$inferSelect)[] }) {
  return (
    <ol className="relative space-y-4 border-l-2 border-stone-200 pl-5">
      {events.map((e) => (
        <li key={e.id} className="relative">
          <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-white bg-brand-500" />
          <p className="text-sm">{e.message}</p>
          <p className="text-xs text-stone-500">{e.createdAt.toLocaleString("en-GB", { timeZone: "Asia/Kathmandu", dateStyle: "medium", timeStyle: "short" })} NPT</p>
        </li>
      ))}
    </ol>
  );
}
