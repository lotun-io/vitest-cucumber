// The payment's steps: Chakra UI's payment form (`src/components/Payment.tsx`) rendered into jsdom's
// document, filled in and paid with as a user does; what it paid is what it called `onPay` with.
import { Given, Then, When } from "@lotun/vitest-cucumber";
import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { expect } from "vitest";
import { Payment } from "../../../src/components/Payment.tsx";
import { renderInShop } from "../render.tsx";

const field = (label: string) => screen.getByRole("textbox", { name: label });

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

Given("a card:", async ({ user, payment }, { dataTable }) => {
  renderInShop(<Payment amount={84.97} onPay={payment.onPay} />);
  for (const [label, value] of Object.entries(dataTable?.rowsHash() ?? {})) {
    await fill(user, label, value);
  }
});

When("its {string} is {string}", async ({ user }, label, value) => {
  await fill(user, label, value);
});

When("I pay by card", async ({ user }) => {
  await user.click(screen.getByRole("button", { name: /^Pay / }));
});

When("I pay with PayPal", async ({ user }) => {
  await user.click(screen.getByRole("radio", { name: "PayPal" }));
  await user.click(screen.getByRole("button", { name: "Continue with PayPal" }));
});

Then("the {string} shows {string}", (_world, label, error) => {
  expect(description(field(label))).toBe(error);
});

Then("it was paid by the card ending {int}", ({ payment }, last4) => {
  expect(payment.onPay).toHaveBeenCalledWith({ method: "card", last4: String(last4) });
});

Then("it was paid with PayPal", ({ payment }) => {
  expect(payment.onPay).toHaveBeenCalledWith({ method: "paypal" });
});

Then("I can't pay by card", () => {
  expect(screen.getByRole("button", { name: /^Pay / })).toHaveProperty("disabled", true);
});
