import { createExtension } from "@lotun/vitest-cucumber";
import { cartSteps } from "cart-steps";
import { expect } from "vitest";

export const cart = createExtension((eb) =>
  eb
    .extend({ cartSteps })
    // The package's World, in this one's.
    .world(({ extensions }) => ({ cart: extensions.cartSteps }))
    .define(({ Given, Then }) => {
      Given("{int} dollars in the cart", ({ world }, dollars) => {
        world.cart.total += dollars;
      });

      Then("the cart is in {word}", ({ world }, currency) => {
        expect(world.cart.currency).toBe(currency);
      });
    }),
);
