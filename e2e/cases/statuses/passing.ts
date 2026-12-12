import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule, steps, support } from "./_meta.ts";

export default testCase({
  name: "a scenario whose steps pass passes",
  files: {
    "features/support/api.ts": support,
    "features/support/expect.ts": expectModule,
    "features/steps/cart.ts": steps,
    "features/cart.feature": `
Feature: Cart

  Scenario: Adding
    Given an empty cart
    When I add 2 items
    Then the cart holds 2 items
`,
  },
  expect: [
    expect.vitest(expect.tests({ "Cart > Adding": "passed" })),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-cart--adding": {
          status: "passed",
          steps: [
            "✓ Given an empty cart",
            "✓ When I add 2 items",
            "✓ Then the cart holds 2 items",
          ],
        },
      }),
    ),
  ],
});
