import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a failing After hook fails its scenario, the other After hooks still run",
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
      expect.written(
        "log.txt",
        `
step a
After 2
After 1
`,
      ),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-after--failing": {
          status: "failed",
          steps: ["✓ Given step a"],
          error: "the cart can't be emptied",
        },
      }),
      expect.written(
        "log.txt",
        `
step a
After 2
After 1
`,
      ),
    ),
  ],
});
