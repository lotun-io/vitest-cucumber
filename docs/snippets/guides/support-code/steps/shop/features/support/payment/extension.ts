import type { ParameterTypes, Support } from "@lotun/vitest-cucumber";
import type { World } from "../world.ts";

/** The support's functions the steps get: the World and the extension's parameter types. */
type ExtensionSupport = Support<{
  world: World;
  parameterTypes: typeof parameterTypes;
}>;

const parameterTypes = {
  card: {
    regexp: /(Visa|Mastercard) (\d{4})/,
    transformer: (_world, brand, last4) => ({ brand, last4 }),
  },
} satisfies ParameterTypes<World>;

export const paymentExtension = {
  parameterTypes,
  steps: ({ When }: ExtensionSupport) => {
    When("I pay with {card}", (world, card) => {
      world.cart.pay(card);
    });
  },
};
