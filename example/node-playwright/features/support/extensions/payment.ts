// The payment's steps: the shop's payment form (`app/`, Chakra UI's `src/components/Payment.tsx`)
// driven from Node with Playwright (`world.page`), as a user would pay; what it paid, the status
// the page shows.
import { createExtension } from "@lotun/vitest-cucumber";
import { expect, type Page } from "@playwright/test";
import { shop } from "./shop.ts";

/** Each card field's test id, by its label (the features' words). */
const fieldIds: Record<string, string> = {
  "Name on card": "payment-name",
  "Card number": "payment-number",
  Expiry: "payment-expiry",
  CVC: "payment-cvc",
};

/** The test id of the field labelled `label`. */
const fieldId = (label: string) => {
  const id = fieldIds[label];
  if (id === undefined) {
    throw new Error(`No card field is labelled "${label}"`);
  }
  return id;
};

const field = (page: Page, label: string) => page.getByTestId(fieldId(label));

export const payment = createExtension((eb) =>
  eb
    // Its World is the shop's.
    .extend({ shop })
    .world(({ extensions }) => extensions.shop)
    .define(({ Given, When, Then }) => {
      Given("a card:", async ({ world: { page }, dataTable }) => {
        await page.goto("/payment");
        for (const [label, value] of Object.entries(dataTable?.rowsHash() ?? {})) {
          await field(page, label).fill(value);
        }
      });

      When("its {string} is {string}", async ({ world: { page } }, label, value) => {
        await field(page, label).fill(value);
      });

      When("I pay by card", async ({ world: { page } }) => {
        await page.getByTestId("payment-submit").click();
      });

      When("I pay with PayPal", async ({ world: { page } }) => {
        // Chakra's radio card: its input is visually hidden, a user clicks the card.
        await page.getByTestId("payment-method-paypal").click();
        await page.getByTestId("payment-submit").click();
      });

      Then("the {string} shows {string}", async ({ world: { page } }, label, error) => {
        await expect(field(page, label)).toHaveAccessibleDescription(error);
      });

      Then("it was paid by the card ending {int}", async ({ world: { page } }, last4) => {
        await expect(page.getByTestId("payment-status")).toHaveText(
          `Paid by the card ending ${String(last4)}`,
        );
      });

      Then("it was paid with PayPal", async ({ world: { page } }) => {
        await expect(page.getByTestId("payment-status")).toHaveText("Paid with PayPal");
      });

      Then("I can't pay by card", async ({ world: { page } }) => {
        await expect(page.getByTestId("payment-submit")).toBeDisabled();
      });
    }),
);
