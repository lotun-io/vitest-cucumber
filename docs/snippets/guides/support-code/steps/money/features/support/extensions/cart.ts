import { createExtension } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { createCart } from "../../../src/cart.ts";

export const cart = createExtension((eb) =>
  eb
    .world(() => ({ cart: createCart(), currency: "USD" }))
    .parameterType(
      "money",
      { regexp: /\$\d+(?:\.\d{2})?/ },
      ({ world }, text) => ({
        amount: Number(text.slice(1)),
        currency: world.currency,
      }),
    )
    .define(({ Given, Then }) => {
      Given("a {string} costing {money}", ({ world }, product, price) => {
        world.cart.add(product, price);
      });

      Then("the total is {money}", ({ world }, total) => {
        // total: { amount: number; currency: string }
        expect(world.cart.total).toBe(total.amount);
      });
    }),
);
