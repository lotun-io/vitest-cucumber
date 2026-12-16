import type { ParameterTypes, Support } from "@lotun/vitest-cucumber";
import type { World } from "../world.ts";

const parameterTypes = {
  card: {
    regexp: /(Visa|Mastercard) (\d{4})/,
    transformer: (_world, brand, last4) => ({ brand, last4 }),
  },
} satisfies ParameterTypes<World>;

export const paymentExtension = {
  parameterTypes,
  steps: ({
    When,
  }: Support<{ world: World; parameterTypes: typeof parameterTypes }>) => {
    When("I pay with {card}", (world, card) => {
      world.cart.pay(card);
    });
  },
};
