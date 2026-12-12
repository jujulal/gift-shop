import type { Order, Payment } from "@/db/schema";

export type CheckoutSession = { redirectUrl: string; providerRef: string | null };

/** Every payment provider implements this. Amounts are minor units in payment.currency. */
export interface PaymentProvider {
  id: "STRIPE" | "PAYPAL" | "MOCK";
  createCheckout(order: Order, payment: Payment, urls: { success: string; cancel: string }): Promise<CheckoutSession>;
  /** Refund `amount` minor units of a captured payment. Returns the provider refund id. */
  refund(payment: Payment, amount: number): Promise<string>;
}

export class PaymentError extends Error {}
