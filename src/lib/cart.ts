import "server-only";
import { cookies } from "next/headers";

/** Cart lives in a cookie so guests can shop before signing in. */
export const CART_COOKIE = "mb_cart";
export type CartLine = { productId: string; quantity: number };

export function parseCart(raw: string | undefined): CartLine[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v
      .filter((l) => typeof l?.productId === "string" && Number.isInteger(l?.quantity) && l.quantity > 0)
      .map((l) => ({ productId: l.productId, quantity: Math.min(l.quantity, 20) }))
      .slice(0, 30);
  } catch {
    return [];
  }
}

export async function getCart(): Promise<CartLine[]> {
  return parseCart((await cookies()).get(CART_COOKIE)?.value);
}

export async function saveCart(lines: CartLine[]) {
  (await cookies()).set(CART_COOKIE, JSON.stringify(lines), { path: "/", maxAge: 60 * 60 * 24 * 30, sameSite: "lax", httpOnly: true });
}

export async function getCartCount() {
  return (await getCart()).reduce((n, l) => n + l.quantity, 0);
}
