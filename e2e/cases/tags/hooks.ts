import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a hook's tags are a Vitest tag expression",
  files: project({
    "features/support/hooks.ts": `
import { Before } from "./api.ts";

Before({ tags: "@smoke && !@slow" }, ({ world }) => {
  world.hooks.push("smoke");
});
Before({ tags: "@cart and (@smoke or @ui-*)" }, ({ world }) => {
  world.hooks.push("cart");
});
Before({ tags: "@ui-*" }, ({ world }) => {
  world.hooks.push("ui");
});
Before({ tags: "@nowhere" }, ({ world }) => {
  world.hooks.push("nowhere");
});
`,
    "features/hooks.feature": `
@cart
Feature: Hooks

  @smoke
  Scenario: Smoke
    Then the hooks were: "smoke, cart"

  @smoke @slow
  Scenario: Smoke and slow
    Then the hooks were: "cart"

  @ui-checkout
  Scenario: A wildcard
    Then the hooks were: "cart, ui"

  Scenario: None
    Then the hooks were: ""
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({
        "Hooks > Smoke": "passed",
        "Hooks > Smoke and slow": "passed",
        "Hooks > A wildcard": "passed",
        "Hooks > None": "passed",
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-hooks--smoke": {
          status: "passed",
          steps: ['✓ Then the hooks were: "smoke, cart"'],
        },
        "empty-feature-hooks--smoke-and-slow": {
          status: "passed",
          steps: ['✓ Then the hooks were: "cart"'],
        },
        "empty-feature-hooks--a-wildcard": {
          status: "passed",
          steps: ['✓ Then the hooks were: "cart, ui"'],
        },
        "empty-feature-hooks--none": {
          status: "passed",
          steps: ['✓ Then the hooks were: ""'],
        },
      }),
    ),
  ],
});
