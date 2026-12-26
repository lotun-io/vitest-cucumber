import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a step hook's tags are a Vitest tag expression too: it runs around the steps of the scenarios it matches",
  files: project({
    "features/support/hooks.ts": `
import { AfterStep, BeforeStep } from "./api.ts";

BeforeStep({ tags: "@smoke && !@slow" }, ({ world }) => {
  world.hooks.push("before smoke");
});
AfterStep({ tags: "@cart" }, ({ world }) => {
  world.hooks.push("after cart");
});
BeforeStep({ tags: "@nowhere" }, ({ world }) => {
  world.hooks.push("nowhere");
});
`,
    "features/steps.feature": `
Feature: Step hooks

  @smoke @cart
  Scenario: Both
    Then a step passes
    Then the hooks were: "before smoke, after cart, before smoke"

  @smoke @slow @cart
  Scenario: After alone
    Then a step passes
    Then the hooks were: "after cart"

  Scenario: None
    Then a step passes
    Then the hooks were: ""
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({
        "Step hooks > Both": "passed",
        "Step hooks > After alone": "passed",
        "Step hooks > None": "passed",
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-step-hooks--both": {
          status: "passed",
          steps: [
            "✓ Then a step passes",
            '✓ Then the hooks were: "before smoke, after cart, before smoke"',
          ],
        },
        "empty-feature-step-hooks--after-alone": {
          status: "passed",
          steps: [
            "✓ Then a step passes",
            '✓ Then the hooks were: "after cart"',
          ],
        },
        "empty-feature-step-hooks--none": {
          status: "passed",
          steps: ["✓ Then a step passes", '✓ Then the hooks were: ""'],
        },
      }),
    ),
  ],
});
