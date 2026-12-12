import "server-only";
import { mockProvider } from "./mock";
import { paypalProvider } from "./paypal";
import { stripeProvider } from "./stripe";
import type { PaymentProvider } from "./types";

export type PayMethod = "CARD" | "PAYPAL";

export function mockAllowed() {
  return process.env.NODE_ENV !== "production" || process.env.ALLOW_MOCK_PAYMENTS === "true";
}

/** Chooses the real provider when keys exist, otherwise the mock in development. */
export function providerFor(method: PayMethod): PaymentProvider {
  if (method === "CARD" && process.env.STRIPE_SECRET_KEY) return stripeProvider;
  if (method === "PAYPAL" && process.env.PAYPAL_CLIENT_ID) return paypalProvider;
  if (mockAllowed()) return mockProvider;
  throw new Error(`${method === "CARD" ? "Card" : "PayPal"} payments are not configured`);
}

export function providerById(id: "STRIPE" | "PAYPAL" | "MOCK"): PaymentProvider {
  return id === "STRIPE" ? stripeProvider : id === "PAYPAL" ? paypalProvider : mockProvider;
}

export * from "./types";
