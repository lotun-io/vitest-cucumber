// What Guides › Support code › Extensions says of an extension in a file of its own (`./world.ts`,
// `./payment/extension.ts`), checked: the steps the page doesn't show, not quoted. `{money}` from
// `.parameterType()`, `{card}` from the extension's own, each typed.
import { Given, Then } from "@lotun/vitest-cucumber";
import { expect } from "vitest";

Given("a {string} costing {money}", (world, product, price) => {
  world.cart.add(product, price);
});

Then("the total is {money}", (world, total) => {
  expect(world.cart.total).toBe(total.amount);
});

Then("it's paid with {card}", (world, card) => {
  expect(world.cart.paidWith).toEqual(card);
  expect(card.last4).toMatch(/^\d{4}$/);
});
