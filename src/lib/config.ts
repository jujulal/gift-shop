/** Single place for brand and business settings. Rename the app by changing BRAND. */
export const BRAND = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME ?? "MayaBox",
  tagline: "Send love home. Gifts delivered across Nepal.",
  supportEmail: "support@mayabox.example",
};

/** Platform commission taken from each seller payout, in basis points (1000 = 10%). */
export const COMMISSION_BPS = Number(process.env.COMMISSION_BPS ?? 1000);

/** Hours after delivery before a payout becomes READY if no dispute is raised. */
export const PAYOUT_HOLD_HOURS = Number(process.env.PAYOUT_HOLD_HOURS ?? 48);

export const MAX_IMAGES_PER_PRODUCT = 8;
export const MAX_VIDEOS_PER_PRODUCT = 1;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

export const CITIES = [
  "Kathmandu",
  "Lalitpur",
  "Bhaktapur",
  "Pokhara",
  "Chitwan",
  "Biratnagar",
  "Butwal",
  "Dharan",
  "Birgunj",
  "Janakpur",
  "Nepalgunj",
  "Dhangadhi",
  "Hetauda",
  "Itahari",
] as const;

export const OCCASIONS = [
  { slug: "birthday", name: "Birthday" },
  { slug: "dashain", name: "Dashain" },
  { slug: "tihar", name: "Tihar" },
  { slug: "anniversary", name: "Anniversary" },
  { slug: "mothers-day", name: "Mother's Day (Aama ko Mukh Herne)" },
  { slug: "fathers-day", name: "Father's Day (Buwa ko Mukh Herne)" },
  { slug: "teej", name: "Teej" },
  { slug: "chhath", name: "Chhath" },
  { slug: "wedding", name: "Wedding" },
  { slug: "valentines", name: "Valentine's Day" },
  { slug: "get-well", name: "Get Well Soon" },
  { slug: "new-baby", name: "New Baby" },
  { slug: "just-because", name: "Just Because" },
] as const;

export type Role = "BUYER" | "SELLER" | "SUPPORT" | "ADMIN";
export const ROLES: Role[] = ["BUYER", "SELLER", "SUPPORT", "ADMIN"];

/** Delivery time slots in Nepal time (Asia/Kathmandu). cutoffHour is the latest hour (NPT) the day before... see delivery.ts */
export const DELIVERY_SLOTS = [
  { id: "morning", label: "Morning (9am to 12pm)", startHour: 9, endHour: 12 },
  { id: "afternoon", label: "Afternoon (12pm to 4pm)", startHour: 12, endHour: 16 },
  { id: "evening", label: "Evening (4pm to 8pm)", startHour: 16, endHour: 20 },
] as const;
export type DeliverySlotId = (typeof DELIVERY_SLOTS)[number]["id"];

/** Hours of notice a seller needs before a slot starts. */
export const SAME_DAY_CUTOFF_HOURS = 4;

/** Days support has to resolve a complaint (Consumer Protection Act guidance). */
export const COMPLAINT_SLA_DAYS = 15;

export const NEPAL_TZ = "Asia/Kathmandu";
