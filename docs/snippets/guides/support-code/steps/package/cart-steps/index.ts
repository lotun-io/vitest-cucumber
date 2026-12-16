import type { ParameterTypes, Support } from "@lotun/vitest-cucumber";

/** What the package needs of a project's World. */
interface World {
  currency: string;
  total: number;
}

/** The support's functions the steps get: the World and the package's parameter types. */
type ExtensionSupport = Support<{
  world: World;
  parameterTypes: typeof parameterTypes;
}>;

const parameterTypes = {
  money: {
    regexp: /\$\d+/,
    transformer: (world, text) => ({
      amount: Number(text.slice(1)),
      currency: world.currency,
    }),
  },
} satisfies ParameterTypes<World>;

export const cartExtension = {
  parameterTypes,
  steps: ({ Then }: ExtensionSupport) => {
    Then("the total is {money}", (world, total) => {
      if (world.total !== total.amount) {
        throw new Error(`the total is ${world.total}`);
      }
    });
  },
};
