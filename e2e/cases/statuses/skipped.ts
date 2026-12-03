import { testCase } from "../../utils/cases.ts";
import { tests } from "../../utils/expect/index.ts";
import { steps, support } from "./_meta.ts";

export default testCase({
  name: "a skipped step skips its scenario, its note the step's",
  files: {
    "features/support/api.ts": support,
    "features/steps/cart.ts": steps,
    "features/cart.feature": `
Feature: Cart

  Scenario: Skipped
    Then it's skipped
`,
  },
  expect: [
    tests({
      "Cart > Skipped": {
        state: "skipped",
        note: "skipped step: Then it's skipped",
      },
    }),
  ],
});
