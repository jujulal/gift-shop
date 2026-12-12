"use server";

import { z } from "zod";
import { and, asc, eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { CITIES, MAX_IMAGES_PER_PRODUCT, MAX_VIDEOS_PER_PRODUCT, OCCASIONS } from "@/lib/config";
import { fieldErrors, nepaliPhone, slugify } from "@/lib/validation";
import { getSellerProfileByUser, requireSeller } from "@/server/sellers";
import { filesFrom, saveUpload, UploadError } from "@/server/storage";
import { audit } from "@/server/audit";
import { FulfillmentError, updateItemStatus } from "@/server/fulfillment";
import type { ItemStatus } from "@/lib/domain/escrow";
import type { FormState } from "./auth";

const rupees = z.coerce.number().min(0, "Must be 0 or more").max(10_000_000).transform((v) => Math.round(v * 100));

function uniqueSlug(table: typeof s.products | typeof s.sellerProfiles, base: string, ignoreId?: string) {
  const root = slugify(base) || "item";
  for (let n = 0; ; n++) {
    const candidate = n ? `${root}-${n + 1}` : root;
    const hit = db.select({ id: table.id }).from(table).where(eq(table.slug, candidate)).get();
    if (!hit || hit.id === ignoreId) return candidate;
  }
}

const onboardingSchema = z
  .object({
    shopName: z.string().trim().min(2, "Enter your shop name").max(80),
    description: z.string().trim().max(1000).default(""),
    city: z.enum(CITIES, { message: "Choose your city" }),
    address: z.string().trim().min(5, "Enter your shop address").max(200),
    phone: nepaliPhone,
    panVatNumber: z.string().trim().regex(/^\d{9}$/, "PAN/VAT is 9 digits"),
    payoutMethod: z.enum(["BANK", "ESEWA", "KHALTI"]),
    bankName: z.string().trim().max(80).optional(),
    bankAccountName: z.string().trim().max(80).optional(),
    bankAccountNumber: z.string().trim().max(40).optional(),
    walletId: z.string().trim().max(40).optional(),
    agreement: z.literal("on", { message: "You must accept the seller agreement" }),
  })
  .superRefine((v, ctx) => {
    if (v.payoutMethod === "BANK") {
      for (const k of ["bankName", "bankAccountName", "bankAccountNumber"] as const)
        if (!v[k]) ctx.addIssue({ code: "custom", path: [k], message: "Required for bank payouts" });
    } else if (!v.walletId) ctx.addIssue({ code: "custom", path: ["walletId"], message: "Enter your wallet ID (mobile number)" });
  });

export async function saveSellerProfile(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser(["SELLER"]);
  const parsed = onboardingSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const v = parsed.data;

  const areas: { city: string; feeNpr: number }[] = [];
  for (const c of CITIES) {
    if (form.get(`area_${c}`) === "on") {
      const fee = rupees.safeParse(form.get(`fee_${c}`) || 0);
      if (!fee.success) return { errors: { [`fee_${c}`]: "Invalid fee" } };
      areas.push({ city: c, feeNpr: fee.data });
    }
  }
  if (!areas.length) return { errors: { areas: "Choose at least one city you deliver to" } };

  const existing = getSellerProfileByUser(user.id);
  const values = {
    shopName: v.shopName,
    description: v.description,
    city: v.city,
    address: v.address,
    phone: v.phone,
    panVatNumber: v.panVatNumber,
    bankName: v.payoutMethod === "BANK" ? v.bankName! : null,
    bankAccountName: v.payoutMethod === "BANK" ? v.bankAccountName! : null,
    bankAccountNumber: v.payoutMethod === "BANK" ? v.bankAccountNumber! : null,
    walletProvider: v.payoutMethod === "BANK" ? null : v.payoutMethod,
    walletId: v.payoutMethod === "BANK" ? null : v.walletId!,
  };
  db.transaction((tx) => {
    let id: string;
    if (existing) {
      id = existing.id;
      const payoutFields = ["panVatNumber", "bankName", "bankAccountName", "bankAccountNumber", "walletProvider", "walletId"] as const;
      const payoutChanged = payoutFields.some((k) => (existing[k] ?? null) !== (values[k] ?? null));
      tx.update(s.sellerProfiles)
        .set(payoutChanged ? { ...values, payoutVerifiedAt: null } : values)
        .where(eq(s.sellerProfiles.id, id))
        .run();
      if (payoutChanged) audit(user.id, "PAYOUT_DETAILS_CHANGED", "seller", id, { before: Object.fromEntries(payoutFields.map((k) => [k, existing[k]])) }, tx);
      tx.delete(s.deliveryAreas).where(eq(s.deliveryAreas.sellerId, id)).run();
    } else {
      id = tx
        .insert(s.sellerProfiles)
        .values({ ...values, userId: user.id, slug: uniqueSlug(s.sellerProfiles, v.shopName), agreementAcceptedAt: new Date() })
        .returning()
        .get().id;
    }
    tx.insert(s.deliveryAreas).values(areas.map((a) => ({ ...a, sellerId: id }))).run();
    audit(user.id, existing ? "SELLER_PROFILE_UPDATED" : "SELLER_APPLIED", "seller", id, undefined, tx);
  });
  redirect("/seller?saved=1");
}

const productSchema = z.object({
  title: z.string().trim().min(3, "Enter a title").max(120),
  description: z.string().trim().max(4000).default(""),
  price: rupees.refine((v) => v >= 100, "Minimum price is Rs 1"),
  stock: z.coerce.number().int().min(0).max(100000),
  listingType: z.enum(["LOCAL", "ANYWHERE"]),
  shippingFee: rupees.default(0),
  active: z.literal("on").optional(),
});

export async function saveProduct(_: FormState, form: FormData): Promise<FormState> {
  const { user, profile } = await requireSeller({ approved: true });
  const parsed = productSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const v = parsed.data;
  const occasions = form.getAll("occasions").filter((o): o is string => typeof o === "string" && OCCASIONS.some((x) => x.slug === o));
  const productId = (form.get("id") as string) || null;

  const existing = productId
    ? db.select().from(s.products).where(and(eq(s.products.id, productId), eq(s.products.sellerId, profile.id))).get()
    : null;
  if (productId && !existing) return { errors: { _: "Product not found" } };

  const media = existing ? db.select().from(s.productMedia).where(eq(s.productMedia.productId, existing.id)).all() : [];
  const images = filesFrom(form, "images");
  const videos = filesFrom(form, "video");
  if (media.filter((m) => m.kind === "IMAGE").length + images.length > MAX_IMAGES_PER_PRODUCT)
    return { errors: { images: `Up to ${MAX_IMAGES_PER_PRODUCT} images per product` } };
  if (media.filter((m) => m.kind === "VIDEO").length + videos.length > MAX_VIDEOS_PER_PRODUCT)
    return { errors: { video: "Only one video per product. Remove the current one first." } };
  if (!existing && !images.length) return { errors: { images: "Add at least one photo" } };

  const uploaded: { url: string; kind: "IMAGE" | "VIDEO" }[] = [];
  try {
    for (const f of images) uploaded.push(await saveUpload(f, ["IMAGE"]));
    for (const f of videos) uploaded.push(await saveUpload(f, ["VIDEO"]));
  } catch (e) {
    if (e instanceof UploadError) return { errors: { images: e.message } };
    throw e;
  }

  const values = {
    title: v.title,
    description: v.description,
    priceNpr: v.price,
    stock: v.stock,
    listingType: v.listingType,
    shippingFeeNpr: v.listingType === "ANYWHERE" ? v.shippingFee : 0,
    occasions,
    active: v.active === "on",
  };
  const id = db.transaction((tx) => {
    const id = existing
      ? (tx.update(s.products).set(values).where(eq(s.products.id, existing.id)).run(), existing.id)
      : tx.insert(s.products).values({ ...values, sellerId: profile.id, slug: uniqueSlug(s.products, v.title) }).returning().get().id;
    let pos = media.length;
    for (const u of uploaded) tx.insert(s.productMedia).values({ productId: id, kind: u.kind, url: u.url, position: pos++ }).run();
    audit(user.id, existing ? "PRODUCT_UPDATED" : "PRODUCT_CREATED", "product", id, undefined, tx);
    return id;
  });
  revalidatePath("/seller/products");
  redirect(`/seller/products/${id}?saved=1`);
}

export async function deleteMedia(form: FormData) {
  const { profile } = await requireSeller({ approved: true });
  const mediaId = String(form.get("mediaId"));
  const m = db
    .select({ id: s.productMedia.id, productId: s.productMedia.productId })
    .from(s.productMedia)
    .innerJoin(s.products, eq(s.products.id, s.productMedia.productId))
    .where(and(eq(s.productMedia.id, mediaId), eq(s.products.sellerId, profile.id)))
    .get();
  if (m) db.delete(s.productMedia).where(eq(s.productMedia.id, m.id)).run();
  revalidatePath(`/seller/products/${m?.productId}`);
}

export async function makeCoverImage(form: FormData) {
  const { profile } = await requireSeller({ approved: true });
  const mediaId = String(form.get("mediaId"));
  const productId = String(form.get("productId"));
  const owned = db.select({ id: s.products.id }).from(s.products).where(and(eq(s.products.id, productId), eq(s.products.sellerId, profile.id))).get();
  if (!owned) return;
  const all = db.select().from(s.productMedia).where(eq(s.productMedia.productId, productId)).orderBy(asc(s.productMedia.position)).all();
  const ordered = [...all.filter((m) => m.id === mediaId), ...all.filter((m) => m.id !== mediaId)];
  db.transaction((tx) => ordered.forEach((m, i) => tx.update(s.productMedia).set({ position: i }).where(eq(s.productMedia.id, m.id)).run()));
  revalidatePath(`/seller/products/${productId}`);
}

export async function toggleProduct(form: FormData) {
  const { profile } = await requireSeller({ approved: true });
  const id = String(form.get("id"));
  db.update(s.products)
    .set({ active: sql`not ${s.products.active}` })
    .where(and(eq(s.products.id, id), eq(s.products.sellerId, profile.id)))
    .run();
  revalidatePath("/seller/products");
}

export async function updateOrderItem(_: FormState, form: FormData): Promise<FormState> {
  const { user, profile } = await requireSeller({ approved: true });
  const itemId = String(form.get("itemId"));
  const to = String(form.get("to")) as ItemStatus;
  if (!["ACCEPTED", "OUT_FOR_DELIVERY", "DELIVERED"].includes(to)) return { errors: { _: "Invalid status" } };
  let photoUrl: string | null = null;
  if (to === "DELIVERED") {
    const [photo] = filesFrom(form, "photo");
    if (!photo) return { errors: { photo: "Upload a delivery photo" } };
    try {
      photoUrl = (await saveUpload(photo, ["IMAGE"])).url;
    } catch (e) {
      if (e instanceof UploadError) return { errors: { photo: e.message } };
      throw e;
    }
  }
  try {
    updateItemStatus({ itemId, sellerId: profile.id, to, actorId: user.id, photoUrl, otp: (form.get("otp") as string) || null });
  } catch (e) {
    if (e instanceof FulfillmentError) return { errors: { _: e.message } };
    throw e;
  }
  revalidatePath("/seller/orders");
  return { ok: true, message: "Updated" };
}
