import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a failing Before hook fails its scenario: the Before hooks after it and its steps don't run, its After hooks do, given its error",
  files: project(
    `
import { After, Before, log } from "./api.ts";

Before(() => {
  log("Before");
  throw new Error("the cart is gone");
});
Before(() => log("second Before"));
After(({ result, error }) =>
  log(\`After \${String(result?.status)} \${error instanceof Error ? error.message : "-"}\`),
);
`,
    {
      "features/before.feature": `
Feature: Before

  Scenario: Failing
    Given step a
`,
    },
  ),
  expect: [
    expect.vitest(
      expect.tests({
        "Before > Failing": { state: "failed", error: "the cart is gone" },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-before--failing": {
          status: "failed",
          steps: [],
          error: "the cart is gone",
        },
      }),
    ),
    expect.all(
      expect.written(
        "log.txt",
        `
Before
After FAILED the cart is gone
`,
      ),
    ),
  ],
});
