import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";

export function getSellerProfileByUser(userId: string) {
  return db.select().from(s.sellerProfiles).where(eq(s.sellerProfiles.userId, userId)).get() ?? null;
}

/** For seller pages: signed-in SELLER with a profile. approved=true also requires admin approval. */
export async function requireSeller({ approved = false } = {}) {
  const user = await requireUser(["SELLER"], "/seller");
  const profile = getSellerProfileByUser(user.id);
  if (!profile) redirect("/seller/onboarding");
  if (approved && profile.status !== "APPROVED") redirect("/seller");
  return { user, profile };
}

export function getDeliveryAreas(sellerId: string) {
  return db.select().from(s.deliveryAreas).where(eq(s.deliveryAreas.sellerId, sellerId)).all();
}

export function sellerProducts(sellerId: string) {
  return db.select().from(s.products).where(eq(s.products.sellerId, sellerId)).orderBy(desc(s.products.createdAt)).all();
}

export function sellerOwnedProduct(sellerId: string, productId: string) {
  return db.select().from(s.products).where(and(eq(s.products.id, productId), eq(s.products.sellerId, sellerId))).get() ?? null;
}
