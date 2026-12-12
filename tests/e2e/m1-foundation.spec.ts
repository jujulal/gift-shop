import { expect, test } from "@playwright/test";
import { USERS, cards, login, pickCity, pickCurrency } from "./helpers";

test.describe("M1 home and layout", () => {
  test("home renders brand, hero, occasions and product grid", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: /MayaBox/ }).first()).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Send love home");
    await expect(page.getByRole("link", { name: "Dashain", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Tihar", exact: true })).toBeVisible();
    await expect(cards(page).first()).toBeVisible();
  });

  test("no horizontal scroll at this viewport", async ({ page }) => {
    await page.goto("/");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("search box is visible on every viewport", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("textbox", { name: "Search gifts" }).filter({ visible: true })).toHaveCount(1);
  });
});

test.describe("M1 city and currency picker", () => {
  test("Pokhara shows only Pokhara local shops plus deliver-anywhere products", async ({ page }) => {
    await page.goto("/");
    await pickCity(page, "Pokhara");
    const all = cards(page);
    const n = await all.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      const card = all.nth(i);
      const text = await card.innerText();
      if (text.includes("Local delivery")) expect(text).toContain("Pokhara Lakeside Gifts");
    }
    await expect(page.getByText("Thamel Cake House")).toHaveCount(0);
  });

  test("city choice survives reload (cookie)", async ({ page }) => {
    await page.goto("/");
    await pickCity(page, "Kathmandu");
    await page.reload();
    await expect(page.getByLabel("Recipient city")).toHaveValue("Kathmandu");
  });

  test("clearing the city shows all products again", async ({ page }) => {
    await page.goto("/");
    await pickCity(page, "Pokhara");
    await page.getByLabel("Recipient city").selectOption("");
    await expect(page.getByRole("heading", { name: "Popular gifts" })).toBeVisible();
  });

  test("currency switch converts prices and keeps NPR reference", async ({ page }) => {
    await page.goto("/");
    await pickCurrency(page, "AUD");
    const price = cards(page).first().locator(".text-brand-700").first();
    await expect(price).toContainText("A$");
    await expect(price).toContainText("NPR");
    await pickCurrency(page, "NPR");
    await expect(cards(page).first()).not.toContainText("A$");
  });

  test("invalid city cookie value is ignored", async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: "mb_city", value: "<script>x</script>", url: baseURL! }]);
    await page.goto("/");
    await expect(page.getByLabel("Recipient city")).toHaveValue("");
  });
});

test.describe("M1 auth and roles", () => {
  test("wrong password shows an error", async ({ page }) => {
    await login(page, USERS.buyer, "wrong-password");
    await expect(page.getByRole("alert").filter({ hasText: "incorrect" })).toContainText("incorrect");
  });

  test("buyer login lands on home and shows Orders + Log out", async ({ page }) => {
    await login(page, USERS.buyer);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("link", { name: "Orders" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Log out" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Support" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
  });

  test("seller login redirects to /seller and shows My shop", async ({ page }) => {
    await login(page, USERS.seller);
    await expect(page).toHaveURL(/\/seller/);
    await expect(page.getByRole("link", { name: "My shop" })).toBeVisible();
  });

  test("support login redirects to /support", async ({ page }) => {
    await login(page, USERS.support);
    await expect(page).toHaveURL(/\/support/);
    await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
  });

  test("admin sees Support and Admin links", async ({ page }) => {
    await login(page, USERS.admin);
    await expect(page.getByRole("banner").getByRole("link", { name: "Admin" })).toBeVisible();
    await expect(page.getByRole("banner").getByRole("link", { name: "Support" })).toBeVisible();
  });

  test("logout clears the session", async ({ page }) => {
    await login(page, USERS.buyer);
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  });

  test("register a new buyer", async ({ page }) => {
    const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@mayabox.test`;
    await page.goto("/register");
    await page.getByLabel("Send gifts").check();
    await page.getByLabel("Full name").fill("E2E Buyer");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Country you live in").fill("USA");
    await page.getByLabel("Password").fill("password123");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("button", { name: "Log out" })).toBeVisible();
  });

  test("duplicate email is rejected", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Full name").fill("Dup");
    await page.getByLabel("Email").fill(USERS.buyer);
    await page.getByLabel("Password").fill("password123");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("already exists")).toBeVisible();
  });

  test("login ?next does not redirect off-site (backslash trick)", async ({ page, baseURL }) => {
    await login(page, USERS.buyer, undefined, "/\\example.com");
    expect(new URL(page.url()).host).toBe(new URL(baseURL!).host);
  });

  test("forged session cookie is not accepted", async ({ page, context, baseURL }) => {
    const header = Buffer.from(JSON.stringify({ alg: "HS256" })).toString("base64url");
    const body = Buffer.from(JSON.stringify({ role: "ADMIN", sub: "x" })).toString("base64url");
    await context.addCookies([{ name: "mb_session", value: `${header}.${body}.bad`, url: baseURL! }]);
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  });
});
