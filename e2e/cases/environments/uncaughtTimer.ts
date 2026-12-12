import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { steps, support } from "./_meta.ts";

export default testCase({
  name: "an error thrown in a timer fails the step running then, in each of Vitest's environments",
  files: {
    "features/support/api.ts": support,
    "features/steps/cart.ts": steps,
    "features/steps/timer.ts": `
import { When } from "../support/api.ts";

When("a timer throws while I wait", () => {
  setTimeout(() => {
    throw new Error("thrown in a timer");
  }, 0);
  return new Promise((resolve) => setTimeout(resolve, 50));
});
`,
    "features/timer.feature": `
# @vitest-environment <environment>
Feature: Timer

  Scenario: Throwing
    When a timer throws while I wait
    Then the cart has 0 items

  Scenario: The next one
    Given 1 items in the cart
    Then the cart has 1 items
`,
  },
  examples: [
    { environment: "node" },
    { environment: "jsdom" },
    { environment: "happy-dom" },
    { environment: "edge-runtime" },
  ],
  expect: [
    expect.vitest(
      expect.tests({
        "Timer > Throwing": { state: "failed", error: "thrown in a timer" },
        "Timer > The next one": "passed",
      }),
      expect.output("❯ features/timer.feature:5:5\n"),
    ),
  ],
});
