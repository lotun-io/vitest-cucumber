import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { page, steps, support } from "./_meta.ts";

export default testCase({
  name: "a feature file's comment is its own environment, the others' the run's",
  files: {
    "features/support/api.ts": support,
    "features/steps/cart.ts": steps,
    "features/page.feature": `# @vitest-environment happy-dom${page}`,
    "features/cart.feature": `
Feature: Cart

  Scenario: In Node
    Then there is no document
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Page > Clicking": "passed",
        "Page > Clicking again": "passed",
        "Cart > In Node": "passed",
      }),
    ),
  ],
});
