import { createExtension } from "@lotun/vitest-cucumber";

/** The package's own state: each scenario's cart. */
interface Cart {
  currency: string;
  total: number;
}

export const cartSteps = createExtension((eb) =>
  eb
    .world((): Cart => ({ currency: "USD", total: 0 }))
    .parameterType("money", { regexp: /\$\d+/ }, ({ world }, text) => ({
      amount: Number(text.slice(1)),
      currency: world.currency,
    }))
    .define(({ Then }) => {
      Then("the total is {money}", ({ world }, total) => {
        if (world.total !== total.amount) {
          throw new Error(`the total is ${world.total}`);
        }
      });
    }),
);
