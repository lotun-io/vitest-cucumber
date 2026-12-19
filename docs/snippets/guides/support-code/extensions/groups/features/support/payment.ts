import { createExtension } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { shopTypes } from "./types.ts";
import type { World } from "./world.ts";

export const paymentSteps = createExtension((eb) =>
  eb<World>()
    .extend(shopTypes)
    .parameterType("card", {
      regexp: /(Visa|Mastercard) (\d{4})/,
      transformer: (_world, brand, last4) => ({ brand, last4 }),
    })
    .define(({ When, Then }) => {
      When("I pay with {card}", (world, card) => {
        world.cart.pay(card);
      });
      Then("{money} is paid with {card}", (world, paid, card) => {
        expect(world.cart.total).toBe(paid.amount);
        expect(world.cart.paidWith).toEqual(card);
      });
    }),
);
