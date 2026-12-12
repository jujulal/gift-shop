/** Whole days from now until `d` (negative when overdue). */
export function daysUntil(d: Date, now = new Date()): number {
  return Math.ceil((d.getTime() - now.getTime()) / 86400_000);
}
