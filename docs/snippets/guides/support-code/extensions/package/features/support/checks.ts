// What Guides › Support code › Extensions says of an extension package
// (`../../cart-steps/index.ts`, the package, installed as `cart-steps`; `./world.ts`), checked: the
// steps the page doesn't show, not quoted. The package's `Then` and `{money}`, on the project's
// World.
import { expect } from "vitest";
import { support } from "./world.ts";

const { Given, Then } = support;

Given("{int} dollars in the cart", (world, dollars) => {
  world.total += dollars;
});

Then("the cart is in {word}", (world, currency) => {
  expect(world.currency).toBe(currency);
});
