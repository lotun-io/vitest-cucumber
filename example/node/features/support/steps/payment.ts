import { Given, Then, When } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { type CardDetails, cardErrors } from "../../../src/payment.ts";

/** A card's field, by the label the payment form shows it under. */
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

Given("a card:", (world, { dataTable }) => {
  for (const [label, value] of Object.entries(dataTable?.rowsHash() ?? {})) {
    world.card[fieldOf(label)] = value;
  }
});

When("its {string} is {string}", (world, label, value) => {
  world.card[fieldOf(label)] = value;
});

Then("the card can be used", (world) => {
  expect(cardErrors(world.card)).toEqual({});
});

Then("the {string} shows {string}", (world, label, error) => {
  expect(cardErrors(world.card)[fieldOf(label)]).toBe(error);
});
