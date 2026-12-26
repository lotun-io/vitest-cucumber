import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule } from "../expectModule.ts";

export default testCase({
  name: "without defineSupport's world and context makers, a scenario's World and the run's context are undefined",
  files: {
    "features/support/api.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given, Before, BeforeAll } = defineSupport();
`,
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": `
import { expect } from "../support/expect.ts";
import { Before, BeforeAll, Given } from "../support/api.ts";

const seen: unknown[] = [];
BeforeAll(({ context }) => {
  seen.push(context);
});
Before(({ world }) => {
  seen.push(world);
});
Given("nothing was made", ({ world }) => {
  expect([...seen, world]).toEqual([undefined, undefined, undefined]);
});
`,
    "features/none.feature": `
Feature: None

  Scenario: Nothing made
    Given nothing was made
`,
  },
  expect: [
    expect.vitest(expect.tests({ "None > Nothing made": "passed" })),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-none--nothing-made": {
          status: "passed",
          steps: ["✓ Given nothing was made"],
        },
      }),
    ),
  ],
});
