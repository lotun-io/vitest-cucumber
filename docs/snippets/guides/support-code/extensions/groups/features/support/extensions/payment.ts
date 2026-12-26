import { createExtension } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { shop } from "./shop.ts";

export const payment = createExtension((eb) =>
  eb
    .extend({ shop })
    // The same World: each scenario has one shop.
    .world(({ extensions }) => extensions.shop)
    .parameterType(
      "card",
      { regexp: /(Visa|Mastercard) (\d{4})/ },
      (_, brand, last4) => ({ brand, last4 }),
    )
    .define(({ When, Then }) => {
      When("I pay with {card}", ({ world }, card) => {
        world.cart.pay(card);
      });

      Then("{money} is paid with {card}", ({ world }, paid, card) => {
        expect(world.cart.total).toBe(paid.amount);
        expect(world.cart.paidWith).toEqual(card);
      });
    }),
);
