import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule } from "../expectModule.ts";

export default testCase({
  name: "a step package: one object, its parameter types and its steps, that the project's defineSupport().extend takes, its parameter types usable in the project's steps",
  files: {
    // The package: types of the plugin alone, no function of it (the project gives its own).
    "packages/cart-steps/index.ts": `
import type { ParameterTypes, Support } from "@lotun/vitest-cucumber";

export interface Cart {
  currency: string;
  items: { sku: string; price: number }[];
}

const parameterTypes = {
  money: {
    regexp: /\\$\\d+/,
    transformer: (world, text) => ({
      amount: Number(text.slice(1)),
      currency: world.cart.currency,
    }),
  },
  sku: { regexp: /[A-Z]{3}-\\d+/ },
} satisfies ParameterTypes<{ cart: Cart }>;

export const cartExtension = {
  parameterTypes,
  steps: ({
    Given,
    Then,
  }: Support<{
    world: { cart: Cart };
    parameterTypes: typeof parameterTypes;
  }>) => {
    Given("the item {sku} costing {money}", (world, sku, price) => {
      world.cart.items.push({ sku, price: price.amount });
    });
    Then("the cart's total is {money}", (world, total) => {
      const sum = world.cart.items.reduce((all, item) => all + item.price, 0);
      if (sum !== total.amount) {
        throw new Error(
          "the cart's total is $" + String(sum) + ", not $" + String(total.amount),
        );
      }
    });
  },
};
`,
    "features/support/api.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { type Cart, cartExtension } from "../../packages/cart-steps/index.ts";

export const { Given, Then } = defineSupport()
  .world(() => ({ cart: { currency: "USD", items: [] } as Cart, coupon: 0 }))
  .extend(cartExtension)
  .extend({
    parameterTypes: {
      percent: {
        regexp: /\\d+%/,
        transformer: (_world, text) => Number(text.slice(0, -1)),
      },
    },
  });
`,
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": `
import { expect } from "../support/expect.ts";
import { Given, Then } from "../support/api.ts";

Given("a {percent} coupon", (world, percent) => {
  world.coupon = percent;
});
// The package's parameter type in the project's own step.
Then("I pay {money}", (world, price) => {
  const total = world.cart.items.reduce((all, item) => all + item.price, 0);
  expect(price).toEqual({
    amount: total * (1 - world.coupon / 100),
    currency: "USD",
  });
});
`,
    "features/cart.feature": `
Feature: Cart

  Scenario: The package and the project
    Given the item ABC-1 costing $10
    And the item XYZ-22 costing $30
    And a 50% coupon
    Then the cart's total is $40
    And I pay $20

  Scenario: Failing in the package
    Given the item ABC-1 costing $10
    Then the cart's total is $99
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Cart > The package and the project": "passed",
        "Cart > Failing in the package": {
          state: "failed",
          error: "the cart's total is $10, not $99",
        },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-cart--the-package-and-the-project": {
          status: "passed",
          steps: [
            "✓ Given the item ABC-1 costing $10",
            "✓ And the item XYZ-22 costing $30",
            "✓ And a 50% coupon",
            "✓ Then the cart's total is $40",
            "✓ And I pay $20",
          ],
        },
        "empty-feature-cart--failing-in-the-package": {
          status: "failed",
          steps: [
            "✓ Given the item ABC-1 costing $10",
            "✗ Then the cart's total is $99",
          ],
          error: "the cart's total is $10, not $99",
        },
      }),
    ),
  ],
});
