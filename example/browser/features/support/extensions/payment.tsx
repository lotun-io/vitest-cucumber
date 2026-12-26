// The payment's steps: Chakra UI's payment form (`src/components/Payment.tsx`) rendered in the page
// itself, filled in and paid with as a user does; what it paid is what it called `onPay` with.
import { createExtension } from "@lotun/vitest-cucumber";
import { expect, vi } from "vitest";
import { page } from "vitest/browser";
import { Payment } from "../../../src/components/Payment.tsx";
import type { Paid } from "../../../src/components/payment.ts";
import { shop } from "./shop.tsx";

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

const field = (label: string) => page.getByTestId(fieldId(label));

export const payment = createExtension((eb) =>
  eb
    .extend({ shop })
    .world(({ extensions }) => ({
      ...extensions.shop,
      /** What the payment form is given to call once it's paid. */
      onPay: vi.fn<(paid: Paid) => void>(),
    }))
    .define(({ Given, When, Then }) => {
      Given("a card:", async ({ world, dataTable }) => {
        await world.render(<Payment amount={84.97} onPay={world.onPay} />);
        for (const [label, value] of Object.entries(dataTable?.rowsHash() ?? {})) {
          await field(label).fill(value);
        }
      });

      When("its {string} is {string}", async (_, label, value) => {
        await field(label).fill(value);
      });

      When("I pay by card", async () => {
        await page.getByTestId("payment-submit").click();
      });

      When("I pay with PayPal", async () => {
        // Chakra's radio card: its input is visually hidden, a user clicks the card.
        await page.getByTestId("payment-method-paypal").click();
        await page.getByTestId("payment-submit").click();
      });

      Then("the {string} shows {string}", async (_, label, error) => {
        await expect.element(field(label)).toHaveAccessibleDescription(error);
      });

      Then("it was paid by the card ending {int}", ({ world }, last4) => {
        expect(world.onPay).toHaveBeenCalledWith({ method: "card", last4: String(last4) });
      });

      Then("it was paid with PayPal", ({ world }) => {
        expect(world.onPay).toHaveBeenCalledWith({ method: "paypal" });
      });

      Then("I can't pay by card", async () => {
        await expect.element(page.getByTestId("payment-submit")).toBeDisabled();
      });
    }),
);
