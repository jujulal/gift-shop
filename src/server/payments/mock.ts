import type { PaymentProvider } from "./types";

/** Local development provider: a fake hosted page at /pay/mock/[paymentId]. Disabled in production. */
export const mockProvider: PaymentProvider = {
  id: "MOCK",
  async createCheckout(_order, payment) {
    return { redirectUrl: `/pay/mock/${payment.id}`, providerRef: `mock_${payment.id}` };
  },
  async refund(payment, amount) {
    return `mock_refund_${payment.id}_${amount}`;
  },
};
