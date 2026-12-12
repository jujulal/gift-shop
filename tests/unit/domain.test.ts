import { describe, expect, it } from "vitest";
import { normalizeNepaliPhone, slugify } from "@/lib/validation";
import { convertFromNpr, commissionOf, formatMoney } from "@/lib/money";
import { isAvailableIn, lineDeliveryFee } from "@/lib/domain/availability";
import { quote } from "@/lib/domain/pricing";
import { canTransition, deriveOrderStatus, payoutAmounts, sellerNextStatuses, shouldRelease } from "@/lib/domain/escrow";
import { availableSlots, isSlotAvailable, nepalParts, slotStartUtc, upcomingDeliveryDates } from "@/lib/domain/delivery";

describe("Nepali phone", () => {
  it.each([
    ["9812345678", "+9779812345678"],
    ["+977 981-234-5678", "+9779812345678"],
    ["9779712345678", "+9779712345678"],
    ["9612345678", "+9779612345678"],
  ])("accepts %s", (input, out) => expect(normalizeNepaliPhone(input)).toBe(out));
  it.each(["981234567", "8812345678", "98123456789", "01-4412345", "abc"])("rejects %s", (input) =>
    expect(normalizeNepaliPhone(input)).toBeNull(),
  );
});

describe("money", () => {
  const rates = { NPR: 1, USD: 137, CAD: 98, AUD: 89, GBP: 172, EUR: 148 };
  it("converts NPR to USD rounding up", () => {
    expect(convertFromNpr(250000, "USD", rates)).toBe(1825); // Rs 2,500 -> $18.25 (1824.8 up)
    expect(convertFromNpr(250000, "NPR", rates)).toBe(250000);
  });
  it("computes commission", () => {
    expect(commissionOf(100000, 1000)).toBe(10000);
    expect(commissionOf(12345, 1000)).toBe(1235);
  });
  it("formats", () => {
    expect(formatMoney(1825, "USD")).toBe("$18.25");
    expect(formatMoney(250000, "NPR")).toContain("2,500");
  });
});

describe("availability", () => {
  it("shows ANYWHERE products for every city", () => {
    expect(isAvailableIn({ listingType: "ANYWHERE", sellerCities: [] }, "Pokhara")).toBe(true);
  });
  it("shows LOCAL products only where the seller delivers", () => {
    const p = { listingType: "LOCAL" as const, sellerCities: ["Kathmandu", "Lalitpur"] };
    expect(isAvailableIn(p, "Lalitpur")).toBe(true);
    expect(isAvailableIn(p, "Pokhara")).toBe(false);
  });
  it("prices delivery per line", () => {
    const areas = [{ city: "Kathmandu", feeNpr: 15000 }];
    expect(lineDeliveryFee({ listingType: "LOCAL", shippingFeeNpr: 0 }, areas, "Kathmandu")).toBe(15000);
    expect(lineDeliveryFee({ listingType: "LOCAL", shippingFeeNpr: 0 }, areas, "Pokhara")).toBeNull();
    expect(lineDeliveryFee({ listingType: "ANYWHERE", shippingFeeNpr: 30000 }, areas, "Pokhara")).toBe(30000);
  });
});

describe("pricing", () => {
  it("charges local delivery once per seller and shipping per anywhere line", () => {
    const q = quote(
      [
        { productId: "a", sellerId: "s1", listingType: "LOCAL", unitPriceNpr: 100000, quantity: 1, deliveryFeeNpr: 15000 },
        { productId: "b", sellerId: "s1", listingType: "LOCAL", unitPriceNpr: 50000, quantity: 2, deliveryFeeNpr: 15000 },
        { productId: "c", sellerId: "s2", listingType: "ANYWHERE", unitPriceNpr: 200000, quantity: 1, deliveryFeeNpr: 30000 },
      ],
      "USD",
      { NPR: 1, USD: 100, CAD: 1, AUD: 1, GBP: 1, EUR: 1 },
    );
    expect(q.subtotalNpr).toBe(400000);
    expect(q.deliveryFeeNpr).toBe(45000);
    expect(q.totalNpr).toBe(445000);
    expect(q.chargeAmount).toBe(4450);
  });
});

describe("escrow", () => {
  it("allows only forward transitions", () => {
    expect(canTransition("PENDING", "ACCEPTED")).toBe(true);
    expect(canTransition("PENDING", "DELIVERED")).toBe(false);
    expect(canTransition("DELIVERED", "ACCEPTED")).toBe(false);
    expect(sellerNextStatuses("ACCEPTED")).toEqual(["OUT_FOR_DELIVERY"]);
  });
  it("splits payout and commission", () => {
    expect(payoutAmounts(115000, 1000)).toEqual({ grossNpr: 115000, commissionNpr: 11500, netNpr: 103500 });
  });
  it("releases only HELD payouts after the hold window", () => {
    const now = new Date("2026-12-12T00:00:00Z");
    expect(shouldRelease({ status: "HELD", releaseAfter: new Date("2026-12-11T00:00:00Z") }, now)).toBe(true);
    expect(shouldRelease({ status: "HELD", releaseAfter: new Date("2026-12-13T00:00:00Z") }, now)).toBe(false);
    expect(shouldRelease({ status: "HELD", releaseAfter: null }, now)).toBe(false);
    expect(shouldRelease({ status: "ON_HOLD", releaseAfter: new Date(0) }, now)).toBe(false);
    expect(shouldRelease({ status: "READY", releaseAfter: new Date(0) }, now)).toBe(false);
  });
  it("derives order status from items", () => {
    expect(deriveOrderStatus("PAID", ["PENDING", "PENDING"])).toBe("PAID");
    expect(deriveOrderStatus("PAID", ["ACCEPTED", "PENDING"])).toBe("IN_PROGRESS");
    expect(deriveOrderStatus("IN_PROGRESS", ["DELIVERED", "CANCELLED"])).toBe("DELIVERED");
    expect(deriveOrderStatus("PAID", ["REFUNDED", "REFUNDED"])).toBe("REFUNDED");
    expect(deriveOrderStatus("PENDING_PAYMENT", ["PENDING"])).toBe("PENDING_PAYMENT");
  });
});

describe("delivery slots (Nepal time UTC+5:45)", () => {
  it("converts now to Nepal wall time", () => {
    expect(nepalParts(new Date("2026-12-12T20:00:00Z"))).toEqual({ date: "2026-12-13", hour: 1, minute: 45 });
  });
  it("computes slot start in UTC", () => {
    expect(slotStartUtc("2026-12-13", "morning").toISOString()).toBe("2026-12-13T03:15:00.000Z");
  });
  it("applies the 4 hour cutoff", () => {
    // 10:00 NPT on Dec 13 = 04:15Z. Morning (9am) gone; afternoon at 12 is only 2h away; evening at 4pm open.
    const now = new Date("2026-12-13T04:15:00Z");
    expect(isSlotAvailable("2026-12-13", "afternoon", now)).toBe(false);
    expect(availableSlots("2026-12-13", now).map((s) => s.id)).toEqual(["evening"]);
    expect(upcomingDeliveryDates(2, now)).toEqual(["2026-12-13", "2026-12-14"]);
  });
});
