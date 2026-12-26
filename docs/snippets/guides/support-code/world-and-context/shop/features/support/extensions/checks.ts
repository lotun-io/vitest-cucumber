// What Guides › Support code › World and context says of `./shop.ts`, checked: not quoted.
import { createExtension } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { shop } from "./shop.ts";

export const checks = createExtension((eb) =>
  eb
    .extend({ shop })
    .world(({ extensions }) => extensions.shop)
    .define(({ When, Then }) => {
      When("I add {int} {string}", ({ world }, quantity, product) => {
        world.cart.add(product, quantity);
      });
      Then("the cart at {string} has {int} items", ({ world }, url, items) => {
        expect(world.cartUrl).toBe(url);
        expect(world.cart.items).toBe(items);
      });
    }),
);
