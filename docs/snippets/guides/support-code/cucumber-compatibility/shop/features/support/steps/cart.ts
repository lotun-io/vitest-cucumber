import { When } from "@cucumber/cucumber";
import { Then } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import type { ShopWorld } from "../support.ts";

// Written for Cucumber: the World is `this`.
When(
  "I add {int} {string}",
  function (this: ShopWorld, quantity: number, product: string) {
    this.cart.add(product, quantity);
  },
);

// The plugin's own: the same World, in its first argument.
Then("the cart has {int} items", ({ world }, items) => {
  expect(world.cart.items).toBe(items);
});
