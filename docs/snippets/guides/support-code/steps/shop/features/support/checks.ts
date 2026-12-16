// What Guides › Support code › Steps says of parameter types and extensions (`./world.ts`,
// `./payment/extension.ts`, `./steps/total.ts`), checked: the steps the page doesn't show, not
// quoted. `{money}` from `.extend()`, `{card}` from an extension's own, each typed.
import { Given, Then } from "@lotun/vitest-cucumber";
import { expect } from "vitest";

Given("a {string} costing {money}", (world, product, price) => {
  world.cart.add(product, price);
});

Then("it's paid with {card}", (world, card) => {
  expect(world.cart.paidWith).toEqual(card);
  expect(card.last4).toMatch(/^\d{4}$/);
});
