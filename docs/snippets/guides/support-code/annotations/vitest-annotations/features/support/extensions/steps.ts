// The feature's steps, on `./cart.ts`' World: not quoted.
import { createExtension } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { cart } from "./cart.ts";

export const steps = createExtension((eb) =>
  eb
    .extend({ cart })
    .world(({ extensions }) => extensions.cart)
    .define(({ When, Then }) => {
      When("I add {int} {string}", ({ world }, quantity, product) => {
        world.cart.add(product, quantity);
      });
      Then("the cart has {int} items", ({ world }, items) => {
        expect(world.cart.items).toBe(items);
      });
    }),
);
