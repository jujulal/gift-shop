/** Browse rule: a product is shown for a recipient city when it ships anywhere, or the seller delivers locally there. */
export type AvailabilityInput = {
  listingType: "LOCAL" | "ANYWHERE";
  sellerCities: string[];
};

export function isAvailableIn(p: AvailabilityInput, city: string | null | undefined): boolean {
  if (p.listingType === "ANYWHERE") return true;
  if (!city) return true; // no city picked yet: show everything, check at checkout
  return p.sellerCities.includes(city);
}

/** Delivery fee in NPR minor units for one cart line, or null if it cannot be delivered to the city. */
export function lineDeliveryFee(
  p: { listingType: "LOCAL" | "ANYWHERE"; shippingFeeNpr: number },
  areas: { city: string; feeNpr: number }[],
  city: string,
): number | null {
  if (p.listingType === "ANYWHERE") return p.shippingFeeNpr;
  const area = areas.find((a) => a.city === city);
  return area ? area.feeNpr : null;
}
