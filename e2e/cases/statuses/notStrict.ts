import { testCase } from "../../utils/cases.ts";
import { tests } from "../../utils/expect/index.ts";
import { notStrict } from "../configs.ts";
import { steps, support } from "./_meta.ts";

export default testCase({
  name: "without strict, a pending step skips its scenario, its note the step's",
  config: notStrict,
  files: {
    "features/support/api.ts": support,
    "features/steps/cart.ts": steps,
    "features/cart.feature": `
Feature: Cart

  Scenario: Pending
    Then it isn't done yet
`,
  },
  expect: [
    tests({
      "Cart > Pending": {
        state: "skipped",
        note: "pending step: Then it isn't done yet",
      },
    }),
  ],
});
