import { createExtension } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { createCart } from "../../../src/cart.ts";

export const cart = createExtension((eb) =>
  eb
    .world(() => ({ cart: createCart() }))
    .define(({ When, Then }) => {
      When("I add {int} {string}", ({ world }, quantity, product) => {
        world.cart.add(product, quantity);
      });

      // Not quoted: what the step did, checked.
      Then("the cart has {int} items", ({ world }, items) => {
        expect(world.cart.items).toBe(items);
      });
    }),
);
