import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { notStrict } from "../configs.ts";
import { expectModule, steps, support } from "./_meta.ts";

export default testCase({
  name: "without strict, a pending step skips its scenario, its note the step's and its reason",
  config: notStrict,
  files: {
    "features/support/api.ts": support,
    "features/support/expect.ts": expectModule,
    "features/steps/cart.ts": steps,
    "features/cart.feature": `
Feature: Cart

  Scenario: Pending
    Then it isn't done yet
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Cart > Pending": {
          state: "skipped",
          note: "pending step: Then it isn't done yet (next week)",
        },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-cart--pending": {
          status: "passed",
          steps: [
            "✓ Then it isn't done yet",
            "✓ Skipped: pending step: Then it isn't done yet (next week)",
          ],
        },
      }),
    ),
  ],
});
