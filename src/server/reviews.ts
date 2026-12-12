import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";

export function productReviews(productId: string) {
  return db
    .select({ id: s.reviews.id, rating: s.reviews.rating, comment: s.reviews.comment, createdAt: s.reviews.createdAt, author: s.users.name })
    .from(s.reviews)
    .innerJoin(s.users, eq(s.users.id, s.reviews.userId))
    .where(and(eq(s.reviews.kind, "PRODUCT"), eq(s.reviews.productId, productId)))
    .orderBy(desc(s.reviews.createdAt))
    .limit(50)
    .all();
}

export function sellerReviews(sellerId: string) {
  return db
    .select({ id: s.reviews.id, rating: s.reviews.rating, comment: s.reviews.comment, createdAt: s.reviews.createdAt, author: s.users.name })
    .from(s.reviews)
    .innerJoin(s.users, eq(s.users.id, s.reviews.userId))
    .where(and(eq(s.reviews.kind, "SELLER"), eq(s.reviews.sellerId, sellerId)))
    .orderBy(desc(s.reviews.createdAt))
    .limit(50)
    .all();
}
