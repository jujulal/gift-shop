"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCart, saveCart } from "@/lib/cart";

export async function addToCart(form: FormData) {
  const productId = String(form.get("productId"));
  const quantity = Math.max(1, Math.min(20, Number(form.get("quantity")) || 1));
  const cart = await getCart();
  const line = cart.find((l) => l.productId === productId);
  if (line) line.quantity = Math.min(20, line.quantity + quantity);
  else cart.push({ productId, quantity });
  await saveCart(cart);
  redirect(form.get("buyNow") ? "/checkout" : "/cart");
}

export async function updateCartLine(form: FormData) {
  const productId = String(form.get("productId"));
  const quantity = Number(form.get("quantity"));
  const cart = (await getCart())
    .map((l) => (l.productId === productId ? { ...l, quantity: Math.min(20, Math.max(0, quantity || 0)) } : l))
    .filter((l) => l.quantity > 0);
  await saveCart(cart);
  revalidatePath("/cart");
}
