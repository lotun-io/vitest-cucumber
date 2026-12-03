import { testCase } from "../../utils/cases.ts";
import { tests } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a hook's tags are a Vitest tag expression",
  files: project({
    "features/support/hooks.ts": `
import { Before } from "./api.ts";

Before("@smoke && !@slow", (world) => {
  world.hooks.push("smoke");
});
Before({ tags: "@cart and (@smoke or @ui-*)" }, (world) => {
  world.hooks.push("cart");
});
Before("@ui-*", (world) => {
  world.hooks.push("ui");
});
Before("@nowhere", (world) => {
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
    tests({
      "Hooks > Smoke": "passed",
      "Hooks > Smoke and slow": "passed",
      "Hooks > A wildcard": "passed",
      "Hooks > None": "passed",
    }),
  ],
});
