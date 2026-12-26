import { createExtension } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { shop } from "./shop.ts";

export const cart = createExtension((eb) =>
  eb
    .extend({ shop })
    // Its World is the shop's.
    .world(({ extensions }) => extensions.shop)
    .define(({ Given, Then }) => {
      Given("a {string} costing {money}", ({ world }, product, price) => {
        world.cart.add(product, price);
      });

      Then("the total is {money}", ({ world }, total) => {
        expect(world.cart.total).toBe(total.amount);
      });
    }),
);
