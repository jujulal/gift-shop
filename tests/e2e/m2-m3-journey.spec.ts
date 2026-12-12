import { expect, test, type Page } from "@playwright/test";
import { USERS, login } from "./helpers";
import { files } from "./fixtures";

/**
 * M2 + M3 end-to-end journey on the MOCK payment provider:
 * seller applies -> admin approves -> seller lists LOCAL (Dharan) + ANYWHERE products with media ->
 * buyer browses by city -> checkout -> pays -> seller fulfils with photo -> buyer confirms + reviews.
 */
test.describe.configure({ mode: "serial" });

const run = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const state: { project?: string } = {};
const sellerEmail = () => `seller-${run}-${state.project}@mayabox.test`;
const buyerEmail = () => `buyer-${run}-${state.project}@mayabox.test`;
const shopName = () => `E2E Shop ${run} ${state.project}`;
const localTitle = () => `E2E Local Cake ${run} ${state.project}`;
const anyTitle = () => `E2E Pashmina ${run} ${state.project}`;
let orderUrl = "";

async function signOut(page: Page) {
  await page.context().clearCookies();
}

async function register(page: Page, email: string, type: "Send gifts" | "Sell gifts", name: string) {
  await page.goto("/register");
  await page.getByLabel(type).check();
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();
}

test.beforeEach(async ({}, info) => {
  state.project = info.project.name;
});

test("seller registers and submits onboarding with KYC", async ({ page }) => {
  await register(page, sellerEmail(), "Sell gifts", "E2E Seller");
  await expect(page).toHaveURL(/\/seller\/onboarding/);
  await page.locator('[name="shopName"]').fill(shopName());
  await page.locator('[name="phone"]').fill("9812345678");
  await page.locator('#city').selectOption("Dharan");
  await page.locator('[name="address"]').fill("Bhanu Chowk, Dharan-8");
  await page.locator('[name="area_Dharan"]').check();
  await page.locator('[name="fee_Dharan"]').fill("150");
  await page.locator('[name="panVatNumber"]').fill("123456789");
  await page.locator('[name="payoutMethod"][value="ESEWA"]').check();
  await page.locator('[name="walletId"]').fill("9812345678");
  await page.locator('[name="agreement"]').check();
  await page.getByRole("button", { name: "Save shop" }).click();
  await expect(page).toHaveURL(/\/seller(\?|$)/);
});

test("pending seller cannot add products", async ({ page }) => {
  await login(page, sellerEmail());
  await page.goto("/seller/products/new");
  await expect(page).not.toHaveURL(/\/seller\/products\/new/);
});

test("buyer and seller cannot open admin approvals", async ({ page }) => {
  await login(page, sellerEmail());
  await page.goto("/admin/sellers");
  await expect(page).not.toHaveURL(/\/admin\/sellers/);
  await signOut(page);
  await login(page, USERS.buyer);
  await page.goto("/admin/sellers");
  await expect(page).not.toHaveURL(/\/admin\/sellers/);
});

test("admin approves the seller", async ({ page }) => {
  await login(page, USERS.admin);
  await page.goto("/admin/sellers");
  const row = page.locator("li").filter({ hasText: shopName() });
  await expect(row).toContainText("123456789");
  await row.getByRole("button", { name: "Approve" }).click();
  await expect(row.getByRole("button", { name: "Suspend" })).toBeVisible();
});

test("seller rejects a renamed non-image upload", async ({ page }) => {
  await login(page, sellerEmail());
  await page.goto("/seller/products/new");
  await page.locator('#title').fill("Should not save");
  await page.locator('[name="price"]').fill("1000");
  await page.locator('[name="stock"]').fill("5");
  await page.locator('[name="images"]').setInputFiles(files.fakeJpg());
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(page.getByText(/Unsupported file/)).toBeVisible();
});

test("seller lists a LOCAL product with photo and video", async ({ page }) => {
  await login(page, sellerEmail());
  await page.goto("/seller/products/new");
  await page.locator('#title').fill(localTitle());
  await page.locator('#description').fill("Fresh chocolate cake, delivered in Dharan.");
  await page.locator('[name="price"]').fill("1500");
  await page.locator('[name="stock"]').fill("10");
  await page.locator('[name="listingType"][value="LOCAL"]').check();
  await page.locator('[name="occasions"][value="birthday"]').check();
  await page.locator('[name="images"]').setInputFiles([files.png("a.png"), files.png("b.png")]);
  await page.locator('[name="video"]').setInputFiles(files.mp4());
  const active = page.locator('[name="active"]');
  if (!(await active.isChecked())) await active.check();
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(page).toHaveURL(/\/seller\/products\/[^/]+\?saved=1/);
});

test("seller lists a DELIVER-ANYWHERE product", async ({ page }) => {
  await login(page, sellerEmail());
  await page.goto("/seller/products/new");
  await page.locator('#title').fill(anyTitle());
  await page.locator('[name="price"]').fill("4000");
  await page.locator('[name="stock"]').fill("10");
  await page.locator('[name="listingType"][value="ANYWHERE"]').check();
  await page.locator('[name="shippingFee"]').fill("300");
  await page.locator('[name="occasions"][value="dashain"]').check();
  await page.locator('[name="images"]').setInputFiles(files.png());
  const active = page.locator('[name="active"]');
  if (!(await active.isChecked())) await active.check();
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(page).toHaveURL(/\/seller\/products\/[^/]+\?saved=1/);
});

test("browse: LOCAL product only for its delivery city, ANYWHERE everywhere", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Recipient city").selectOption("Kathmandu");
  await expect(page.getByRole("heading", { name: "Gifts that deliver to Kathmandu" })).toBeVisible();
  await page.goto(`/products?q=${encodeURIComponent(run)}`);
  await expect(page.getByText(anyTitle())).toBeVisible();
  await expect(page.getByText(localTitle())).toHaveCount(0);

  await page.getByLabel("Recipient city").selectOption("Dharan");
  await expect(page.getByText("delivered to Dharan")).toBeVisible();
  await expect(page.getByText(localTitle())).toBeVisible();
  await expect(page.getByText(anyTitle())).toBeVisible();
});

test("product page shows images, video and listing type", async ({ page }) => {
  await page.goto(`/products?q=${encodeURIComponent(localTitle())}`);
  await page.locator("ul li.card a").filter({ hasText: localTitle() }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: localTitle(), exact: true })).toBeVisible();
  await expect(page.locator("video")).toHaveCount(1);
  await expect(page.getByText("Local delivery").first()).toBeVisible();
});

test("buyer abroad checks out and pays (mock card)", async ({ page }) => {
  await register(page, buyerEmail(), "Send gifts", "E2E Buyer Abroad");
  await expect(page.getByRole("button", { name: "Log out" })).toBeVisible();
  await page.getByLabel("Recipient city").selectOption("Dharan");
  await expect(page.getByRole("heading", { name: "Gifts that deliver to Dharan" })).toBeVisible();
  await page.getByLabel("Currency").selectOption("AUD");
  await expect(page.getByText("A$").first()).toBeVisible();
  await page.goto(`/products?q=${encodeURIComponent(localTitle())}`);
  await page.locator("ul li.card a").filter({ hasText: localTitle() }).first().click();
  await page.getByRole("button", { name: "Send this gift" }).click();
  await page.waitForURL(/\/checkout/);
  await page.locator('[name="recipientName"]').fill("Aama Rai");
  await page.locator('[name="recipientPhone"]').fill("98 4123 4567");
  await page.locator('[name="recipientAddress"]').fill("Ghopa Camp Road, Dharan-15");
  await page.locator('[name="recipientLandmark"]').fill("Near the clock tower");
  const slot = page.locator('[name="deliverySlot"]').first();
  if (!(await slot.isChecked())) await slot.check();
  await page.locator('[name="giftMessage"]').fill("Happy birthday Aama, love from Sydney");
  await page.locator('[name="payMethod"][value="CARD"]').check();
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page).toHaveURL(/\/pay\/mock\//);
  await page.getByRole("button", { name: "Simulate successful payment" }).click();
  await expect(page).toHaveURL(/\/orders\/[^/?]+/);
  await expect(page.getByText("Payment received").first()).toBeVisible();
  orderUrl = new URL(page.url()).pathname;
});

test("checkout rejects a non-Nepali phone number", async ({ page }) => {
  await login(page, buyerEmail());
  await page.getByLabel("Recipient city").selectOption("Dharan");
  await expect(page.getByRole("heading", { name: "Gifts that deliver to Dharan" })).toBeVisible();
  await page.goto(`/products?q=${encodeURIComponent(anyTitle())}`);
  await page.locator("ul li.card a").filter({ hasText: anyTitle() }).first().click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await page.waitForURL(/\/cart/);
  await page.getByRole("link", { name: "Checkout" }).click();
  await page.waitForURL(/\/checkout/);
  await page.locator('[name="recipientName"]').fill("Buwa");
  await page.locator('[name="recipientPhone"]').fill("+1 416 555 0100");
  await page.locator('[name="recipientAddress"]').fill("Somewhere in Dharan");
  const slot = page.locator('[name="deliverySlot"]').first();
  if (!(await slot.isChecked())) await slot.check();
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByText(/valid Nepali mobile/)).toBeVisible();
});

test("another buyer cannot open this order", async ({ page }) => {
  expect(orderUrl).not.toBe("");
  await login(page, USERS.buyer);
  const res = await page.goto(orderUrl);
  expect(res?.status()).toBe(404);
});

test("seller cannot mark delivered without a photo, then fulfils with photo", async ({ page }) => {
  await login(page, sellerEmail());
  await page.goto("/seller/orders");
  const card = page.locator("li").filter({ hasText: localTitle() });
  await card.getByRole("button", { name: "Accept order" }).click();
  await card.getByRole("button", { name: "Out for delivery" }).click();
  const photo = card.locator('[name="photo"]');
  await expect(photo).toHaveAttribute("required", "");
  await photo.setInputFiles(files.png("delivered.png"));
  await card.getByRole("button", { name: "Mark delivered" }).click();
  await expect(card.getByText("DELIVERED", { exact: false }).first()).toBeVisible();
});

test("buyer sees delivery photo, confirms receipt and reviews", async ({ page }) => {
  await login(page, buyerEmail());
  await page.goto(orderUrl);
  await expect(page.getByAltText("Photo of the delivered gift")).toBeVisible();
  await page.getByRole("button", { name: "Yes, confirm received" }).click();
  await expect(page.getByRole("button", { name: "Yes, confirm received" })).toHaveCount(0);
  const forms = page.locator("form").filter({ has: page.getByRole("button", { name: "Submit review" }) });
  await expect(forms).toHaveCount(2); // product + seller
  for (const label of [`Review “${localTitle()}”`, `How was ${shopName()}?`]) {
    const form = forms.filter({ hasText: label });
    await form.locator('label:has([name="rating"][value="5"])').click();
    await form.locator('[name="comment"]').fill("Aama loved it!");
    await form.getByRole("button", { name: "Submit review" }).click();
    await expect(page.getByText(label)).toHaveCount(0);
  }
  // product rating now shows on the product page
  await page.goto(`/products?q=${encodeURIComponent(localTitle())}`);
  await expect(page.locator("ul li.card").filter({ hasText: localTitle() })).toContainText("(1)");
});

test("seller payout shows amount after commission", async ({ page }) => {
  await login(page, sellerEmail());
  await page.goto("/seller/payouts");
  // Rs 1,500 cake + Rs 150 delivery = Rs 1,650 gross, 10% commission -> Rs 1,485 net
  await expect(page.getByText(/1,485/).first()).toBeVisible();
});

let order2Url = "";

test("second order: buyer pays, then files a complaint, payout goes on hold", async ({ page }) => {
  await login(page, buyerEmail());
  await page.getByLabel("Recipient city").selectOption("Dharan");
  await expect(page.getByRole("heading", { name: "Gifts that deliver to Dharan" })).toBeVisible();
  await page.goto("/cart");
  // cart may still hold the pashmina from the phone-validation test
  if (await page.getByText("Your cart is empty").count()) {
    await page.goto(`/products?q=${encodeURIComponent(anyTitle())}`);
    await page.locator("ul li.card a").filter({ hasText: anyTitle() }).first().click();
    await page.getByRole("button", { name: "Add to cart" }).click();
    await page.waitForURL(/\/cart/);
  }
  await page.getByRole("link", { name: "Checkout" }).click();
  await page.waitForURL(/\/checkout/);
  await page.locator('[name="recipientName"]').fill("Buwa Rai");
  await page.locator('[name="recipientPhone"]').fill("9801234567");
  await page.locator('[name="recipientAddress"]').fill("Ghopa Camp Road, Dharan-15");
  const slot = page.locator('[name="deliverySlot"]').first();
  if (!(await slot.isChecked())) await slot.check();
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await page.getByRole("button", { name: "Simulate successful payment" }).click();
  await expect(page.getByText("Payment received").first()).toBeVisible();
  order2Url = new URL(page.url()).pathname;
  await page.getByText("Report a problem").click();
  await page.locator('[name="subject"]').fill("Wrong colour");
  await page.locator('[name="body"]').fill("My father says the pashmina has not arrived yet and the seller is not answering.");
  await page.getByRole("button", { name: "Send to support" }).click();
  await expect(page.getByText(/received your complaint/)).toBeVisible();
});

test("support sees the complaint with SLA and the payout on hold", async ({ page }) => {
  await login(page, USERS.support);
  await page.goto("/support/complaints");
  await expect(page.getByText("Wrong colour").first()).toBeVisible();
  await page.goto(order2Url.replace("/orders/", "/support/orders/"));
  await expect(page.getByText(shopName()).first()).toBeVisible();
  await expect(page.locator("section.card").filter({ has: page.getByRole("heading", { name: "Seller payouts (escrow)" }) })).toContainText(/on hold/i);
});

test("escrow: support 'Release' must not make an undelivered payout ready", async ({ page }) => {
  test.fail(true, "Known bug #6: remove this line once fixed");
  await login(page, USERS.support);
  await page.goto(order2Url.replace("/orders/", "/support/orders/"));
  const payouts = page.locator("section.card").filter({ has: page.getByRole("heading", { name: "Seller payouts (escrow)" }) });
  await payouts.getByRole("button", { name: "Release" }).click();
  await login(page, USERS.admin);
  await page.goto("/admin/payouts"); // runs the release job
  await page.goto(order2Url.replace("/orders/", "/support/orders/"));
  // the item is still PENDING (never delivered), so the money must stay in escrow
  await expect(page.locator("section.card").filter({ has: page.getByRole("heading", { name: "Seller payouts (escrow)" }) })).not.toContainText(/ready/i);
});

test("support issues a full refund on the undelivered order", async ({ page }) => {
  await login(page, USERS.support);
  await page.goto(order2Url.replace("/orders/", "/support/orders/"));
  page.once("dialog", (d) => d.accept());
  await page.locator('[name="mode"][value="FULL"]').check();
  await page.locator("#reason").fill("Not delivered, buyer asked for refund");
  await page.getByRole("button", { name: "Issue refund" }).click();
  await expect(page.getByText(/Full refund of/)).toBeVisible();
  await page.reload();
  await expect(page.locator("section.card").filter({ has: page.getByRole("heading", { name: "Seller payouts (escrow)" }) })).toContainText(/cancelled/i);
});

test("partial refund reduces what the seller will be paid", async ({ page }) => {
  test.fail(true, "Known bug #7: remove this line once fixed");
  await login(page, USERS.support);
  await page.goto(orderUrl.replace("/orders/", "/support/orders/"));
  page.once("dialog", (d) => d.accept());
  await page.locator('[name="mode"][value="PARTIAL"]').check();
  await page.locator("#amount").fill("5");
  await page.locator("#reason").fill("Cake slightly damaged");
  await page.getByRole("button", { name: "Issue refund" }).click();
  await expect(page.getByText(/Partial refund of/)).toBeVisible();
  await page.reload();
  const payouts = page.locator("section.card").filter({ has: page.getByRole("heading", { name: "Seller payouts (escrow)" }) });
  // A$5 of A$18.54 was refunded, so the seller's net (Rs 1,485 before) must go down
  await expect(payouts).not.toContainText("1,485");
});
