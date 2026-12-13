// The cart's steps: the shop's cart (`app/`, Chakra UI's `src/components/Cart.tsx`) driven from
// Node with Playwright (`world.page`), as an end-to-end test does.
import { Given, Then, When } from "@lotun/vitest-cucumber";
import { expect, type Page } from "@playwright/test";

/** The cart's line of `product`. */
const line = (page: Page, product: string) => page.getByRole("listitem", { name: product });

/** The amount the summary shows for `label` (Subtotal, Shipping, Total). */
const amount = (page: Page, label: string) => page.locator(`dt:text-is("${label}") + dd`);

Given("a cart with:", async ({ page }, { docString }) => {
  await page.goto(`/cart?${new URLSearchParams({ lines: docString?.content ?? "[]" }).toString()}`);
});

When("I change the quantity of {string} to {int}", async ({ page }, product, quantity) => {
  await line(page, product).getByRole("spinbutton", { name: "Quantity" }).fill(String(quantity));
});

When("I remove {string}", async ({ page }, product) => {
  await line(page, product).getByRole("button", { name: "Remove" }).click();
});

Then("the subtotal is {}", async ({ page }, price) => {
  await expect(amount(page, "Subtotal")).toHaveText(price);
});

Then("shipping is {}", async ({ page }, price) => {
  await expect(amount(page, "Shipping")).toHaveText(price);
});

Then("the total is {}", async ({ page }, price) => {
  await expect(amount(page, "Total")).toHaveText(price);
});

Then("the cart has {int} item(s)", async ({ page }, count) => {
  await expect(
    page.getByRole("heading", { name: `My cart (${String(count)} ${count === 1 ? "item" : "items"})` }),
  ).toBeVisible();
});

Then("the cart is empty", async ({ page }) => {
  await expect(page.getByText("Your cart is empty")).toBeVisible();
});
