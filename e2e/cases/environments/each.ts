import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { steps, support } from "./_meta.ts";

export default testCase({
  name: "a feature runs in each of Vitest's environments, its comment's",
  files: {
    "features/support/api.ts": support,
    "features/steps/cart.ts": steps,
    "features/cart.feature": `
# @vitest-environment <environment>
Feature: Cart

  Scenario: Adding
    Given 2 items in the cart
    And 3 items in the cart
    Then the cart has 5 items

  Scenario: Adding again
    Given 1 items in the cart
    Then the cart has 1 items
`,
  },
  examples: [
    { environment: "node" },
    { environment: "jsdom" },
    { environment: "happy-dom" },
    { environment: "edge-runtime" },
  ],
  expect: [
    expect.vitest(
      expect.tests({
        "Cart > Adding": "passed",
        "Cart > Adding again": "passed",
      }),
    ),
  ],
});
