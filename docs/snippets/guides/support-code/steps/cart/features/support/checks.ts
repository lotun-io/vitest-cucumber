// What Guides › Support code › Steps says of a step's data (`./steps/`), checked: the World and the
// steps the page doesn't show, not quoted.
import { defineSupport, Then } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { createCart } from "../../src/cart.ts";

export const support = defineSupport((sb) =>
  sb({
    world: () => ({
      cart: createCart(),
    }),
  }),
);

declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}

Then("the cart has {int} item(s)", (world, items) => {
  expect(world.cart.items).toBe(items);
});
