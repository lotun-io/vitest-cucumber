import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule, steps, support } from "./_meta.ts";

export default testCase({
  name: "a skipped step skips its scenario, its note the step's and its reason",
  files: {
    "features/support/api.ts": support,
    "features/support/expect.ts": expectModule,
    "features/steps/cart.ts": steps,
    "features/cart.feature": `
Feature: Cart

  Scenario: Skipped
    Then it's skipped
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Cart > Skipped": {
          state: "skipped",
          note: "skipped step: Then it's skipped (not sold here)",
        },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-cart--skipped": {
          status: "passed",
          steps: [
            "✓ Then it's skipped",
            "✓ Skipped: skipped step: Then it's skipped (not sold here)",
          ],
        },
      }),
    ),
  ],
});
