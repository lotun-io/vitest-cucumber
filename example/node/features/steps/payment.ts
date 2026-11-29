import { type DataTable, Given, Then, When } from "@cucumber/cucumber";
import { expect } from "vitest";
import { type CardDetails, cardErrors } from "../../src/payment.ts";
import type { ShopWorld } from "../support/world.ts";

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

Given("a card:", (world: ShopWorld, table: DataTable) => {
  for (const [label, value] of Object.entries(table.rowsHash())) {
    world.card[fieldOf(label)] = value;
  }
});

When("its {string} is {string}", (world: ShopWorld, label: string, value: string) => {
  world.card[fieldOf(label)] = value;
});

Then("the card can be used", (world: ShopWorld) => {
  expect(cardErrors(world.card)).toEqual({});
});

Then("the {string} shows {string}", (world: ShopWorld, label: string, error: string) => {
  expect(cardErrors(world.card)[fieldOf(label)]).toBe(error);
});
