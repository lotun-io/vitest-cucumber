import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { api, steps } from "./_meta.ts";

export default testCase({
  name: "a feature file saved reruns it, its scenarios as saved",
  files: {
    "features/support/api.ts": api,
    "features/steps/cart.ts": steps,
    "features/cart.feature": `
Feature: Cart

  Scenario: Empty
    Given an empty cart
`,
  },
  expect: [expect.vitest(expect.tests({ "Cart > Empty": "passed" }))],
  watch: [
    {
      file: "features/cart.feature",
      text: `
Feature: Cart

  Scenario: Still empty
    Given an empty cart

  Scenario: Undefined
    Given a full cart
`,
      expect: [
        expect.vitest(
          expect.tests({
            "Cart > Still empty": "passed",
            "Cart > Undefined": "failed",
          }),
        ),
      ],
    },
  ],
});
