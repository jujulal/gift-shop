import "server-only";
import { and, asc, desc, eq, inArray, like, or, sql, type SQL } from "drizzle-orm";
import { db, schema as s } from "@/db";

export type ListFilters = {
  city?: string | null;
  occasion?: string | null;
  q?: string | null;
  type?: "LOCAL" | "ANYWHERE" | null;
  sort?: "new" | "price_asc" | "price_desc" | "rating" | null;
  sellerId?: string | null;
  limit?: number;
};

export type ProductCard = {
  id: string;
  slug: string;
  title: string;
  priceNpr: number;
  listingType: "LOCAL" | "ANYWHERE";
  ratingAvg: number;
  ratingCount: number;
  image: string | null;
  shopName: string;
  shopSlug: string;
  sellerCity: string;
};

/**
 * Browse rule (see domain/availability): when a recipient city is chosen, show
 * ANYWHERE products plus LOCAL products whose seller delivers to that city.
 */
export function listProducts(f: ListFilters = {}): ProductCard[] {
  const where: SQL[] = [eq(s.products.active, true), eq(s.sellerProfiles.status, "APPROVED"), sql`${s.products.stock} > 0`];
  if (f.city) {
    where.push(
      or(
        eq(s.products.listingType, "ANYWHERE"),
        sql`exists (select 1 from ${s.deliveryAreas} da where da.seller_id = ${s.products.sellerId} and da.city = ${f.city})`,
      )!,
    );
  }
  if (f.type) where.push(eq(s.products.listingType, f.type));
  if (f.sellerId) where.push(eq(s.products.sellerId, f.sellerId));
  if (f.occasion) where.push(sql`exists (select 1 from json_each(${s.products.occasions}) where value = ${f.occasion})`);
  if (f.q) {
    const term = `%${f.q.trim()}%`;
    where.push(or(like(s.products.title, term), like(s.products.description, term), like(s.sellerProfiles.shopName, term))!);
  }
  const order =
    f.sort === "price_asc"
      ? asc(s.products.priceNpr)
      : f.sort === "price_desc"
        ? desc(s.products.priceNpr)
        : f.sort === "rating"
          ? desc(s.products.ratingAvg)
          : desc(s.products.createdAt);

  return db
    .select({
      id: s.products.id,
      slug: s.products.slug,
      title: s.products.title,
      priceNpr: s.products.priceNpr,
      listingType: s.products.listingType,
      ratingAvg: s.products.ratingAvg,
      ratingCount: s.products.ratingCount,
      image: sql<string | null>`(select url from ${s.productMedia} m where m.product_id = ${s.products.id} and m.kind = 'IMAGE' order by m.position limit 1)`,
      shopName: s.sellerProfiles.shopName,
      shopSlug: s.sellerProfiles.slug,
      sellerCity: s.sellerProfiles.city,
    })
    .from(s.products)
    .innerJoin(s.sellerProfiles, eq(s.products.sellerId, s.sellerProfiles.id))
    .where(and(...where))
    .orderBy(order)
    .limit(f.limit ?? 60)
    .all();
}

export function getProductBySlug(slug: string) {
  const product = db.select().from(s.products).where(eq(s.products.slug, slug)).get();
  if (!product) return null;
  const seller = db.select().from(s.sellerProfiles).where(eq(s.sellerProfiles.id, product.sellerId)).get()!;
  const media = db.select().from(s.productMedia).where(eq(s.productMedia.productId, product.id)).orderBy(asc(s.productMedia.position)).all();
  const areas = db.select().from(s.deliveryAreas).where(eq(s.deliveryAreas.sellerId, seller.id)).all();
  return { product, seller, media, areas };
}

export function getProductsByIds(ids: string[]) {
  if (!ids.length) return [];
  const rows = db
    .select({ product: s.products, seller: s.sellerProfiles })
    .from(s.products)
    .innerJoin(s.sellerProfiles, eq(s.products.sellerId, s.sellerProfiles.id))
    .where(inArray(s.products.id, ids))
    .all();
  const sellerIds = [...new Set(rows.map((r) => r.seller.id))];
  const areas = sellerIds.length ? db.select().from(s.deliveryAreas).where(inArray(s.deliveryAreas.sellerId, sellerIds)).all() : [];
  const images = db
    .select()
    .from(s.productMedia)
    .where(and(inArray(s.productMedia.productId, ids), eq(s.productMedia.kind, "IMAGE")))
    .orderBy(asc(s.productMedia.position))
    .all();
  return rows.map((r) => ({
    ...r,
    areas: areas.filter((a) => a.sellerId === r.seller.id),
    image: images.find((m) => m.productId === r.product.id)?.url ?? null,
  }));
}

export function getShopBySlug(slug: string) {
  const seller = db.select().from(s.sellerProfiles).where(eq(s.sellerProfiles.slug, slug)).get();
  if (!seller) return null;
  const areas = db.select().from(s.deliveryAreas).where(eq(s.deliveryAreas.sellerId, seller.id)).all();
  return { seller, areas };
}
