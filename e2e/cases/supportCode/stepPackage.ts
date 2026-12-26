import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule } from "../expectModule.ts";

export default testCase({
  name: "a step package: an extension, its own World (each scenario's), its parameter types and its steps, that the project's support extends, its parameter types usable in the project's steps, its World placed in the project's by its name",
  files: {
    // The package: an extension (`createExtension`'s), its World its own, its steps `.define()`'s
    // functions.
    "packages/cart-steps/index.ts": `
import { createExtension } from "@lotun/vitest-cucumber";

export interface Cart {
  currency: string;
  items: { sku: string; price: number }[];
}

export const cartExtension = createExtension((eb) =>
  eb
    .world(() => ({ cart: { currency: "USD", items: [] } as Cart }))
    .parameterType("money", { regexp: /\\$\\d+/ }, ({ world }, text) => ({
      amount: Number(text.slice(1)),
      currency: world.cart.currency,
    }))
    .parameterType("sku", { regexp: /[A-Z]{3}-\\d+/ })
    .define(({ Given, Then }) => {
      Given("the item {sku} costing {money}", ({ world }, sku, price) => {
        world.cart.items.push({ sku, price: price.amount });
      });
      Then("the cart's total is {money}", ({ world }, total) => {
        const sum = world.cart.items.reduce((all, item) => all + item.price, 0);
        if (sum !== total.amount) {
          throw new Error(
            "the cart's total is $" + String(sum) + ", not $" + String(total.amount),
          );
        }
      });
    }),
);
`,
    "features/support/api.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { cartExtension } from "../../packages/cart-steps/index.ts";

export const { Given, Then } = defineSupport((sb) =>
  sb
    .extend({ cartExtension })
    .world(({ extensions }) => ({ coupon: 0, cart: extensions.cartExtension.cart }))
    .parameterType("percent", { regexp: /\\d+%/ }, (_, text) => Number(text.slice(0, -1))),
);
`,
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": `
import { expect } from "../support/expect.ts";
import { Given, Then } from "../support/api.ts";

Given("a {percent} coupon", ({ world }, percent) => {
  world.coupon = percent;
});
// The package's parameter type in the project's own step, the package's cart in the project's World.
Then("I pay {money}", ({ world }, price) => {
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
