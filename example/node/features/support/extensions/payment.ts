// The payment's steps (`features/payment/`): the payment's rules called as the app would (`pay`),
// no form.
import { createExtension } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { type CardDetails, pay } from "../../../src/payment.ts";

/** Each scenario's World: a card, and what paying gave. */
interface World {
  /** The card it pays with. */
  card: CardDetails;
  /** Its payment, once made. */
  payment?: ReturnType<typeof pay>;
}

/** A card's field, by the label a payment form shows it under. */
const fields: Record<string, keyof CardDetails> = {
  "Name on card": "name",
  "Card number": "number",
  Expiry: "expiry",
  CVC: "cvc",
};

const fieldOf = (label: string) => {
  const field = fields[label];
  if (!field) {
    throw new Error(`No card field "${label}"`);
  }
  return field;
};

export const payment = createExtension((eb) =>
  eb
    .world((): World => ({ card: { name: "", number: "", expiry: "", cvc: "" } }))
    .define(({ Given, When, Then }) => {
      Given("a card:", ({ world, dataTable }) => {
        for (const [label, value] of Object.entries(dataTable?.rowsHash() ?? {})) {
          world.card[fieldOf(label)] = value;
        }
      });

      When("its {string} is {string}", ({ world }, label, value) => {
        world.card[fieldOf(label)] = value;
      });

      When("I pay by card", ({ world }) => {
        world.payment = pay("card", world.card);
      });

      When("I pay with PayPal", ({ world }) => {
        world.payment = pay("paypal", world.card);
      });

      Then("the {string} shows {string}", ({ world }, label, error) => {
        expect(pay("card", world.card).errors[fieldOf(label)]).toBe(error);
      });

      Then("it was paid by the card ending {int}", ({ world }, last4) => {
        expect(world.payment?.paid).toEqual({ method: "card", last4: String(last4) });
      });

      Then("it was paid with PayPal", ({ world }) => {
        expect(world.payment?.paid).toEqual({ method: "paypal" });
      });

      Then("I can't pay by card", ({ world }) => {
        expect(pay("card", world.card).paid).toBeUndefined();
      });
    }),
);
