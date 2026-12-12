import "server-only";
import { cookies } from "next/headers";
import { CITIES } from "./config";
import { isCurrency, type Currency } from "./money";

export const CITY_COOKIE = "mb_city";
export const CURRENCY_COOKIE = "mb_currency";

export async function getCity(): Promise<string | null> {
  const v = (await cookies()).get(CITY_COOKIE)?.value;
  return v && (CITIES as readonly string[]).includes(v) ? v : null;
}

export async function getCurrency(): Promise<Currency> {
  const v = (await cookies()).get(CURRENCY_COOKIE)?.value;
  return isCurrency(v) ? v : "USD";
}
