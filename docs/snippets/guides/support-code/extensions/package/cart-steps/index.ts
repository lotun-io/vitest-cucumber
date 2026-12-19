import { createExtension } from "@lotun/vitest-cucumber";

/** What the package needs of a project's World. */
interface World {
  currency: string;
  total: number;
}

export const cartExtension = createExtension((eb) =>
  eb<World>()
    .parameterType("money", {
      regexp: /\$\d+/,
      transformer: (world, text) => ({
        amount: Number(text.slice(1)),
        currency: world.currency,
      }),
    })
    .define(({ Then }) => {
      Then("the total is {money}", (world, total) => {
        if (world.total !== total.amount) {
          throw new Error(`the total is ${world.total}`);
        }
      });
    }),
);
