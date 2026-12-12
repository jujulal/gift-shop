import { expect, type Page } from "@playwright/test";

export const PASSWORD = "password123";
export const USERS = {
  buyer: "buyer@mayabox.test",
  seller: "cakes@mayabox.test",
  support: "support@mayabox.test",
  admin: "admin@mayabox.test",
} as const;

export async function login(page: Page, email: string, password = PASSWORD, next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForLoadState("networkidle");
}

/** Picks the recipient city in the header (auto-submits). */
export async function pickCity(page: Page, city: string) {
  await page.getByLabel("Recipient city").selectOption(city);
  // wait until the server action stored the cookie and the page re-rendered
  await expect(page.getByRole("heading", { name: `Gifts that deliver to ${city}` })).toBeVisible();
}

export async function pickCurrency(page: Page, currency: string) {
  await page.getByLabel("Currency").selectOption(currency);
  await expect(page.getByLabel("Currency")).toHaveValue(currency);
}

/** Product cards on the current page. */
export function cards(page: Page) {
  return page.locator("ul li.card");
}
