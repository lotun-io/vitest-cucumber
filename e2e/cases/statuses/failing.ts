import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule, steps, support } from "./_meta.ts";

export default testCase({
  name: "a failing, an undefined and a pending step fail their scenarios",
  files: {
    "features/support/api.ts": support,
    "features/support/expect.ts": expectModule,
    "features/steps/cart.ts": steps,
    "features/cart.feature": `
Feature: Cart

  Scenario: Wrong total
    Given an empty cart
    When I add 2 items
    Then the cart holds 3 items

  Scenario: Undefined
    Given an empty cart
    When I do something nobody defined

  Scenario: Pending
    Then it isn't done yet
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Cart > Wrong total": { state: "failed", error: "expected 2 to be 3" },
        "Cart > Undefined": { state: "failed", error: "Undefined steps:" },
        "Cart > Pending": { state: "failed", error: "Pending steps:" },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-cart--wrong-total": {
          status: "failed",
          steps: [
            "✓ Given an empty cart",
            "✓ When I add 2 items",
            "✗ Then the cart holds 3 items",
          ],
          error: "expected 2 to be 3",
        },
        "empty-feature-cart--undefined": {
          status: "failed",
          steps: ["✓ Given an empty cart"],
          error: "Undefined steps:",
        },
        "empty-feature-cart--pending": {
          status: "failed",
          steps: ["✓ Then it isn't done yet"],
          error: "Pending steps:",
        },
      }),
    ),
  ],
});
