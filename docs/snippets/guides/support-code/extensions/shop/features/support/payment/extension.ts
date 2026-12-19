import { createExtension } from "@lotun/vitest-cucumber";
import type { World } from "../world.ts";

export const paymentExtension = createExtension((eb) =>
  eb<World>()
    .parameterType("card", {
      regexp: /(Visa|Mastercard) (\d{4})/,
      transformer: (_world, brand, last4) => ({ brand, last4 }),
    })
    .define(({ When }) => {
      When("I pay with {card}", (world, card) => {
        world.cart.pay(card);
      });
    }),
);
