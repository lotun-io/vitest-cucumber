import { testCase } from "../../utils/cases.ts";
import { tests } from "../../utils/expect/index.ts";
import { api, checkout, steps } from "./_meta.ts";

export default testCase({
  name: "a line filter is kept: a support file saved reruns only the scenario at that line",
  files: {
    "features/support/api.ts": api,
    "features/steps/cart.ts": steps,
    "features/cart.feature": `
Feature: Cart

  Scenario: Checking out
    Given an empty cart
    Then the cart is checked out

  Scenario: Checking out again
    Given an empty cart
    Then the cart is checked out
`,
  },
  command: "vitest features/cart.feature:7",
  expect: [
    tests({
      "Cart > Checking out": "skipped",
      "Cart > Checking out again": "failed",
    }),
  ],
  watch: [
    {
      file: "features/steps/checkout.ts",
      text: checkout(),
      expect: [
        tests({
          "Cart > Checking out": "skipped",
          "Cart > Checking out again": "passed",
        }),
      ],
    },
  ],
});
