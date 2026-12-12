import { z } from "zod";
import { CITIES } from "./config";

/** Nepali mobile: 98/97/96 + 8 digits, optional +977 / 977 prefix, spaces or dashes allowed. */
export function normalizeNepaliPhone(input: string): string | null {
  const digits = input.replace(/[\s-]/g, "").replace(/^\+/, "");
  const local = digits.startsWith("977") ? digits.slice(3) : digits;
  if (!/^9[678]\d{8}$/.test(local)) return null;
  return `+977${local}`;
}

export const nepaliPhone = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const n = normalizeNepaliPhone(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "Enter a valid Nepali mobile number, e.g. 98XXXXXXXX" });
      return z.NEVER;
    }
    return n;
  });

export const city = z.enum(CITIES);

export const email = z.string().trim().toLowerCase().email("Enter a valid email");
export const password = z.string().min(8, "Password must be at least 8 characters").max(200);

/** Turn a ZodError into { field: message } for forms. */
export function fieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .slice(0, 60);
}
