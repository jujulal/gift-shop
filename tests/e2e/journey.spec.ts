import { expect, test } from "@playwright/test";
import { login, USERS } from "./helpers";

// 1x1 PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test.describe.configure({ mode: "serial" });

test.describe("full journey: list, buy, deliver, release, review", () => {
  test.beforeEach(async ({ baseURL }, info) => test.skip(!baseURL || !["laptop", "phone"].includes(info.project.name), "runs on laptop and phone"));
  const title = `E2E Momo Cake ${Date.now()}`;
  let orderUrl = "";

  test("seller lists a local product with a photo", async ({ page }) => {
    await login(page, USERS.seller);
    await page.goto("/seller/products/new");
    await page.getByLabel("Title").fill(title);
    await page.getByLabel("Price (NPR)").fill("1500");
    await page.getByLabel("Stock").fill("5");
    await page.getByLabel(/^Photos/).setInputFiles({ name: "cake.png", mimeType: "image/png", buffer: PNG });
    await page.getByRole("button", { name: "Save product" }).click();
    await expect(page.getByText("Saved.")).toBeVisible();
  });

  test("buyer abroad picks Kathmandu and pays (mock card)", async ({ page }) => {
    await login(page, USERS.buyer);
    await page.getByLabel("Recipient city").selectOption("Kathmandu");
    await page.waitForLoadState("networkidle");
    await page.goto(`/products?q=${encodeURIComponent(title)}`);
    await page.getByRole("link", { name: new RegExp(title) }).first().click();
    await page.getByRole("button", { name: "Send this gift" }).click();
    await expect(page).toHaveURL(/\/checkout/);
    await page.getByLabel("Recipient name").fill("Aama");
    await page.getByLabel("Recipient mobile (Nepal)").fill("9812345678");
    await page.getByLabel(/^Address in Kathmandu/).fill("Baneshwor, house 12");
    await page.getByLabel(/landmark/).fill("near Everest Bank");
    // browse the map and drop a pin by tapping it
    const map = page.getByTestId("map-picker");
    await expect(map.locator(".leaflet-container, .leaflet-pane").first()).toBeAttached();
    await map.click({ position: { x: 120, y: 90 } });
    await expect(page.getByLabel("Latitude")).toHaveValue(/^27\.\d+/);
    await expect(page.getByLabel("Longitude")).toHaveValue(/^85\.\d+/);
    await expect(map.getByTitle("Delivery pin")).toBeVisible();
    await page.getByRole("button", { name: "Continue to payment" }).click();
    await expect(page).toHaveURL(/\/pay\/mock\//);
    await page.getByRole("button", { name: "Simulate successful payment" }).click();
    await expect(page.getByText(/Payment received\. We/)).toBeVisible();
    orderUrl = new URL(page.url()).pathname;
    await expect(page.getByText(/Map pin/)).toBeVisible();
  });

  test("seller accepts, dispatches and must upload a photo to deliver", async ({ page }) => {
    await login(page, USERS.seller);
    await page.goto("/seller/orders");
    const card = page.locator("li.card", { hasText: title }).first();
    await card.getByRole("button", { name: "Accept order" }).click();
    await expect(card.getByRole("button", { name: "Out for delivery" })).toBeVisible();
    await card.getByRole("button", { name: "Out for delivery" }).click();
    await expect(card.getByRole("button", { name: "Mark delivered" })).toBeVisible();
    await card.getByLabel("Delivery photo (required)").setInputFiles({ name: "proof.png", mimeType: "image/png", buffer: PNG });
    await card.getByRole("button", { name: "Mark delivered" }).click();
    await expect(card.getByText("delivered", { exact: true })).toBeVisible();
  });

  test("buyer sees photo, confirms and reviews product and seller", async ({ page }) => {
    await login(page, USERS.buyer);
    await page.goto(orderUrl);
    await expect(page.getByAltText("Photo of the delivered gift")).toBeVisible();
    await page.getByRole("button", { name: "Yes, confirm received" }).click();
    await expect(page.getByText("completed")).toBeVisible();
    const productReview = page.locator("form", { hasText: `Review “${title}”` });
    await productReview.getByLabel("5 stars").check({ force: true });
    await productReview.getByRole("button", { name: "Submit review" }).click();
    await expect(page.getByText("Your review:")).toBeVisible();
    const sellerReview = page.locator("form", { hasText: "How was Thamel Cake House?" });
    await sellerReview.getByLabel("4 stars").check({ force: true });
    await sellerReview.getByRole("button", { name: "Submit review" }).click();
    await expect(sellerReview).toHaveCount(0);
  });

  test("support sees the order; admin pays the released payout", async ({ page }) => {
    await login(page, USERS.admin);
    await page.goto("/support");
    await expect(page.getByRole("cell", { name: /Aama/ }).first()).toBeVisible();
    await page.goto("/admin/payouts");
    const row = page.locator("tr", { hasText: "Thamel Cake House" }).filter({ has: page.getByRole("button", { name: "Mark paid" }) }).first();
    await row.getByLabel("Transfer reference").fill("NABIL-E2E-1");
    await row.getByRole("button", { name: "Mark paid" }).click();
    await expect(page.locator("tr", { hasText: "NABIL-E2E-1" })).toContainText("paid");
  });
});
