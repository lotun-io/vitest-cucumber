// The payment's steps: Chakra UI's payment form (`src/components/Payment.tsx`) rendered into jsdom's
// document, filled in and paid with as a user does; what it paid is what it called `onPay` with.
import { createExtension } from "@lotun/vitest-cucumber";
import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { expect, vi } from "vitest";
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

const field = (label: string) => screen.getByTestId(fieldId(label));

const fill = async (user: UserEvent, label: string, value: string) => {
  await user.clear(field(label));
  if (value !== "") {
    await user.type(field(label), value);
  }
};

/** What describes `element` to assistive technology: the texts its `aria-describedby` names. */
const description = (element: HTMLElement) =>
  (element.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ")
    .trim();

export const payment = createExtension((eb) =>
  eb
    .extend({ shop })
    .world(({ extensions }) => ({
      ...extensions.shop,
      /** What the payment form is given to call once it's paid. */
      onPay: vi.fn<(paid: Paid) => void>(),
    }))
    .define(({ Given, When, Then }) => {
      Given("a card:", async ({ world: { user, render, onPay }, dataTable }) => {
        render(<Payment amount={84.97} onPay={onPay} />);
        for (const [label, value] of Object.entries(dataTable?.rowsHash() ?? {})) {
          await fill(user, label, value);
        }
      });

      When("its {string} is {string}", async ({ world: { user } }, label, value) => {
        await fill(user, label, value);
      });

      When("I pay by card", async ({ world: { user } }) => {
        await user.click(screen.getByTestId("payment-submit"));
      });

      When("I pay with PayPal", async ({ world: { user } }) => {
        await user.click(screen.getByTestId("payment-method-paypal"));
        await user.click(screen.getByTestId("payment-submit"));
      });

      Then("the {string} shows {string}", (_, label, error) => {
        expect(description(field(label))).toBe(error);
      });

      Then("it was paid by the card ending {int}", ({ world: { onPay } }, last4) => {
        expect(onPay).toHaveBeenCalledWith({ method: "card", last4: String(last4) });
      });

      Then("it was paid with PayPal", ({ world: { onPay } }) => {
        expect(onPay).toHaveBeenCalledWith({ method: "paypal" });
      });

      Then("I can't pay by card", () => {
        expect(screen.getByTestId("payment-submit")).toHaveProperty("disabled", true);
      });
    }),
);
