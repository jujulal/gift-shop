import "server-only";
import { db as defaultDb, schema as s } from "@/db";
import { notifyOrderEvent } from "./notify";

type Writer = Pick<typeof defaultDb, "insert">;

export function audit(actorId: string | null, action: string, entity: string, entityId: string | null, data?: unknown, db: Writer = defaultDb) {
  db.insert(s.auditLogs).values({ actorId, action, entity, entityId, data: data ?? null }).run();
}

export function orderEvent(orderId: string, type: string, message: string, actorId: string | null = null, db: Writer = defaultDb) {
  db.insert(s.orderEvents).values({ orderId, type, message, actorId }).run();
  notifyOrderEvent(orderId, type, message);
}
