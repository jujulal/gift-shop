/**
 * Money helpers. All amounts are integers in the smallest unit (paisa for NPR, cents for USD...).
 * Product prices are stored in NPR. Buyers see and pay in their own currency.
 */
export const CURRENCIES = ["NPR", "USD", "CAD", "AUD", "GBP", "EUR"] as const;
export type Currency = (typeof CURRENCIES)[number];

/** NPR per 1 unit of currency. Override with live rates in production (FX_RATES env as JSON). */
const DEFAULT_RATES: Record<Currency, number> = {
  NPR: 1,
  USD: 137,
  CAD: 98,
  AUD: 89,
  GBP: 172,
  EUR: 148,
};

export function fxRates(): Record<Currency, number> {
  try {
    if (process.env.FX_RATES) return { ...DEFAULT_RATES, ...JSON.parse(process.env.FX_RATES) };
  } catch {
    /* fall back */
  }
  return DEFAULT_RATES;
}

export function isCurrency(v: unknown): v is Currency {
  return typeof v === "string" && (CURRENCIES as readonly string[]).includes(v);
}

/** Convert an NPR minor amount into a target currency minor amount, rounding up to avoid undercharging. */
export function convertFromNpr(nprMinor: number, to: Currency, rates = fxRates()): number {
  if (to === "NPR") return nprMinor;
  return Math.ceil(nprMinor / rates[to]);
}

export function formatMoney(minor: number, currency: Currency): string {
  return new Intl.NumberFormat(currency === "NPR" ? "en-NP" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "NPR" ? 0 : 2,
  }).format(minor / 100);
}

/** Commission in minor units, rounded half up. */
export function commissionOf(amountMinor: number, bps: number): number {
  return Math.round((amountMinor * bps) / 10000);
}
