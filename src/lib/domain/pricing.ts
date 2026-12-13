import { convertFromNpr, fxRates, type Currency } from "../money";

export type PricedLine = {
  productId: string;
  sellerId: string;
  listingType: "LOCAL" | "ANYWHERE";
  unitPriceNpr: number;
  quantity: number;
  /** Fee for this line from availability.lineDeliveryFee. */
  deliveryFeeNpr: number;
};

export type Quote = {
  lines: (PricedLine & { chargedDeliveryNpr: number })[];
  subtotalNpr: number;
  deliveryFeeNpr: number;
  totalNpr: number;
  chargeCurrency: Currency;
  chargeAmount: number;
  fxRate: number;
};

/**
 * Local delivery is charged once per seller (one rider carries every item from that shop),
 * using the highest local fee among that seller's lines. ANYWHERE shipping is charged per line.
 */
export function quote(lines: PricedLine[], currency: Currency, rates = fxRates()): Quote {
  const localFeeCharged = new Set<string>();
  const localMaxFee = new Map<string, number>();
  for (const l of lines) {
    if (l.listingType === "LOCAL") localMaxFee.set(l.sellerId, Math.max(localMaxFee.get(l.sellerId) ?? 0, l.deliveryFeeNpr));
  }
  const priced = lines.map((l) => {
    let chargedDeliveryNpr = 0;
    if (l.listingType === "ANYWHERE") chargedDeliveryNpr = l.deliveryFeeNpr;
    else if (!localFeeCharged.has(l.sellerId)) {
      localFeeCharged.add(l.sellerId);
      chargedDeliveryNpr = localMaxFee.get(l.sellerId) ?? 0;
    }
    return { ...l, chargedDeliveryNpr };
  });
  const subtotalNpr = priced.reduce((s, l) => s + l.unitPriceNpr * l.quantity, 0);
  const deliveryFeeNpr = priced.reduce((s, l) => s + l.chargedDeliveryNpr, 0);
  const totalNpr = subtotalNpr + deliveryFeeNpr;
  return {
    lines: priced,
    subtotalNpr,
    deliveryFeeNpr,
    totalNpr,
    chargeCurrency: currency,
    chargeAmount: convertFromNpr(totalNpr, currency, rates),
    fxRate: rates[currency],
  };
}
