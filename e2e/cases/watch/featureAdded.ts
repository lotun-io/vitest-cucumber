import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { api, cart, checkout, steps } from "./_meta.ts";

export default testCase({
  name: "a feature file added runs, with its new tags",
  files: {
    "features/support/api.ts": api,
    "features/steps/cart.ts": steps,
    "features/steps/checkout.ts": checkout(),
    "features/cart.feature": cart,
  },
  expect: [expect.vitest(expect.tests({ "Cart > Checking out": "passed" }))],
  watch: [
    {
      file: "features/wishlist.feature",
      text: `
@wishlist
Feature: Wishlist

  @later
  Scenario: Saving for later
    Given an empty cart
`,
      expect: [
        expect.vitest(
          expect.tests({ "Wishlist > Saving for later": "passed" }),
        ),
      ],
    },
  ],
});
