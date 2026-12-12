import { DELIVERY_SLOTS, SAME_DAY_CUTOFF_HOURS, type DeliverySlotId } from "../config";

const NPT_OFFSET_MIN = 5 * 60 + 45; // Nepal is UTC+05:45, no DST

/** Wall-clock parts of an instant in Nepal time. */
export function nepalParts(now: Date) {
  const t = new Date(now.getTime() + NPT_OFFSET_MIN * 60_000);
  return {
    date: t.toISOString().slice(0, 10),
    hour: t.getUTCHours(),
    minute: t.getUTCMinutes(),
  };
}

/** The UTC instant a slot starts on a Nepal-time date (YYYY-MM-DD). */
export function slotStartUtc(date: string, slotId: DeliverySlotId): Date {
  const slot = DELIVERY_SLOTS.find((s) => s.id === slotId);
  if (!slot) throw new Error(`Unknown slot ${slotId}`);
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, slot.startHour, 0) - NPT_OFFSET_MIN * 60_000);
}

/** A slot can be booked while at least SAME_DAY_CUTOFF_HOURS remain before it starts. */
export function isSlotAvailable(date: string, slotId: DeliverySlotId, now = new Date()): boolean {
  const start = slotStartUtc(date, slotId).getTime();
  return start - now.getTime() >= SAME_DAY_CUTOFF_HOURS * 3600_000;
}

export function availableSlots(date: string, now = new Date()) {
  return DELIVERY_SLOTS.filter((s) => isSlotAvailable(date, s.id, now));
}

/** Next N delivery dates (Nepal time) that still have at least one open slot. */
export function upcomingDeliveryDates(n = 14, now = new Date()): string[] {
  const out: string[] = [];
  const { date } = nepalParts(now);
  let cursor = new Date(`${date}T00:00:00Z`);
  while (out.length < n) {
    const d = cursor.toISOString().slice(0, 10);
    if (availableSlots(d, now).length) out.push(d);
    cursor = new Date(cursor.getTime() + 86400_000);
  }
  return out;
}

/** Shows when the slot starts in the buyer's own time zone, e.g. for a buyer in Toronto. */
export function slotInBuyerTz(date: string, slotId: DeliverySlotId, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone,
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(slotStartUtc(date, slotId));
  } catch {
    return "";
  }
}
