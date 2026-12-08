import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { api, cart, checkout, steps } from "./_meta.ts";

export default testCase({
  name: "a file filter is kept: a support file saved reruns only the feature files it picks",
  files: {
    "features/support/api.ts": api,
    "features/steps/cart.ts": steps,
    "features/cart.feature": cart,
    "features/other.feature": `
Feature: Other

  Scenario: Checking out too
    Given an empty cart
    Then the cart is checked out
`,
  },
  command: "vitest features/cart.feature",
  expect: [expect.vitest(expect.tests({ "Cart > Checking out": "failed" }))],
  watch: [
    {
      file: "features/steps/checkout.ts",
      text: checkout(),
      expect: [
        expect.vitest(expect.tests({ "Cart > Checking out": "passed" })),
      ],
    },
  ],
});
