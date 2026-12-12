import { releaseDuePayouts } from "@/server/payouts";

/** Call hourly from a scheduler with `Authorization: Bearer $CRON_SECRET`. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  return Response.json({ released: releaseDuePayouts() });
}
