// The payment's steps: the shop's payment form (`app/`, Chakra UI's `src/components/Payment.tsx`)
// driven from Node with Playwright (`world.page`), as a user would pay; what it paid, the status
// the page shows.
import { Given, Then, When } from "@lotun/vitest-cucumber";
import { expect, type Page } from "@playwright/test";

const field = (page: Page, label: string) => page.getByRole("textbox", { name: label });

Given("a card:", async ({ page }, { dataTable }) => {
  await page.goto("/payment");
  for (const [label, value] of Object.entries(dataTable?.rowsHash() ?? {})) {
    await field(page, label).fill(value);
  }
});

When("its {string} is {string}", async ({ page }, label, value) => {
  await field(page, label).fill(value);
});

When("I pay by card", async ({ page }) => {
  await page.getByRole("button", { name: /^Pay / }).click();
});

When("I pay with PayPal", async ({ page }) => {
  // Chakra's radio card: its input is visually hidden, a user clicks the card.
  await page.getByText("PayPal", { exact: true }).click();
  await page.getByRole("button", { name: "Continue with PayPal" }).click();
});

Then("the {string} shows {string}", async ({ page }, label, error) => {
  await expect(field(page, label)).toHaveAccessibleDescription(error);
});

Then("it was paid by the card ending {int}", async ({ page }, last4) => {
  await expect(page.getByRole("status")).toHaveText(`Paid by the card ending ${String(last4)}`);
});

Then("it was paid with PayPal", async ({ page }) => {
  await expect(page.getByRole("status")).toHaveText("Paid with PayPal");
});

Then("I can't pay by card", async ({ page }) => {
  await expect(page.getByRole("button", { name: /^Pay / })).toBeDisabled();
});
