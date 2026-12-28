import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a failing After hook fails its scenario, the After hooks after it (defined before it) don't run",
  files: project(
    `
import { After, log } from "./api.ts";

After(() => log("After 1"));
After(() => {
  log("After 2");
  throw new Error("the cart can't be emptied");
});
`,
    {
      "features/after.feature": `
Feature: After

  Scenario: Failing
    Given step a
`,
    },
  ),
  expect: [
    expect.vitest(
      expect.tests({
        "After > Failing": {
          state: "failed",
          error: "the cart can't be emptied",
        },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-after--failing": {
          status: "failed",
          steps: ["✓ Given step a"],
          error: "the cart can't be emptied",
        },
      }),
      expect.storyConsole(
        "empty-feature-after--failing",
        `
▼ Scenario: Failing
  Error: the cart can't be emptied
Error: the cart can't be emptied
`,
      ),
    ),
    expect.all(
      expect.written(
        "log.txt",
        `
step a
After 2
`,
      ),
    ),
  ],
});
