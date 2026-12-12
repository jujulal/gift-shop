"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { audit } from "@/server/audit";

const SELLER_STATUSES = ["APPROVED", "REJECTED", "SUSPENDED", "PENDING"] as const;

export async function setSellerStatus(form: FormData) {
  const admin = await requireUser(["ADMIN"]);
  const id = String(form.get("sellerId"));
  const status = String(form.get("status")) as (typeof SELLER_STATUSES)[number];
  if (!SELLER_STATUSES.includes(status)) return;
  db.update(s.sellerProfiles).set({ status }).where(eq(s.sellerProfiles.id, id)).run();
  audit(admin.id, `SELLER_${status}`, "seller", id);
  revalidatePath("/admin/sellers");
}
