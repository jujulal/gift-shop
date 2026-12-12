"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db, schema as s } from "@/db";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/auth";
import { email, fieldErrors, password } from "@/lib/validation";
import { CITY_COOKIE, CURRENCY_COOKIE } from "@/lib/prefs";
import { CITIES } from "@/lib/config";
import { isCurrency } from "@/lib/money";

export type FormState = { errors?: Record<string, string>; ok?: boolean; message?: string } | undefined;

function safeNext(v: FormDataEntryValue | null, fallback: string) {
  const n = typeof v === "string" ? v : "";
  return n.startsWith("/") && !n.startsWith("//") ? n : fallback;
}

const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(100),
  email,
  password,
  accountType: z.enum(["BUYER", "SELLER"]),
  country: z.string().trim().max(60).optional(),
});

export async function register(_: FormState, form: FormData): Promise<FormState> {
  const parsed = registerSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const { name, email: mail, password: pw, accountType, country } = parsed.data;
  const exists = db.select({ id: s.users.id }).from(s.users).where(eq(s.users.email, mail)).get();
  if (exists) return { errors: { email: "An account with this email already exists" } };
  const user = db
    .insert(s.users)
    .values({ name, email: mail, passwordHash: await hashPassword(pw), role: accountType, country: country || null })
    .returning()
    .get();
  await createSession(user.id, user.role);
  redirect(accountType === "SELLER" ? "/seller/onboarding" : safeNext(form.get("next"), "/"));
}

const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password") });

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const user = db.select().from(s.users).where(eq(s.users.email, parsed.data.email)).get();
  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    return { errors: { _: "Email or password is incorrect" } };
  }
  await createSession(user.id, user.role);
  const home = user.role === "SELLER" ? "/seller" : user.role === "SUPPORT" || user.role === "ADMIN" ? "/support" : "/";
  redirect(safeNext(form.get("next"), home));
}

export async function logout() {
  await destroySession();
  redirect("/");
}

/** Saves recipient city and display currency in cookies. */
export async function setPreferences(form: FormData) {
  const jar = await cookies();
  const city = form.get("city");
  const currency = form.get("currency");
  const opts = { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" as const };
  if (typeof city === "string") {
    if ((CITIES as readonly string[]).includes(city)) jar.set(CITY_COOKIE, city, opts);
    else if (city === "") jar.delete(CITY_COOKIE);
  }
  if (isCurrency(currency)) jar.set(CURRENCY_COOKIE, currency, opts);
  const ref = (await headers()).get("referer");
  let back = "/";
  try {
    if (ref) back = new URL(ref).pathname + new URL(ref).search;
  } catch {}
  redirect(safeNext(back, "/"));
}
