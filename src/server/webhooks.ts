import "server-only";
import { db, schema as s } from "@/db";

/** Records a provider event. Returns false if it was already processed (idempotency). */
export function claimWebhookEvent(provider: string, eventId: string, type: string): boolean {
  const res = db.insert(s.webhookEvents).values({ provider, eventId, type }).onConflictDoNothing().run();
  return res.changes > 0;
}
