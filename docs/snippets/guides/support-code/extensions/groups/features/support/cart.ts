// What Guides › Support code › Extensions says of parameter types shared by extensions
// (`./types.ts`, `./payment.ts`, `./world.ts`), checked: the cart's steps, a second group extending
// `shopTypes` (the page names it, not shows it). `{money}` once in the support, though both groups
// extend it.
import { createExtension } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { shopTypes } from "./types.ts";
import type { World } from "./world.ts";

export const cartSteps = createExtension((eb) =>
  eb<World>()
    .extend(shopTypes)
    .define(({ Given, Then }) => {
      Given("a {string} costing {money}", (world, product, price) => {
        world.cart.add(product, price);
      });
      Then("the total is {money}", (world, total) => {
        // total: { amount: number; currency: string }
        expect(world.cart.total).toBe(total.amount);
      });
    }),
);
