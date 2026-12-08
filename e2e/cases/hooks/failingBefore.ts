import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a failing Before hook fails its scenario: its steps skipped, its After hooks run",
  files: project(
    `
import { After, Before, log } from "./api.ts";

Before(() => {
  log("Before");
  throw new Error("the cart is gone");
});
After((_world, { result }) => log(\`After \${String(result?.status)}\`));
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
      expect.written(
        "log.txt",
        `
Before
After FAILED
`,
      ),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-before--failing": {
          status: "failed",
          steps: [],
          error: "the cart is gone",
        },
      }),
      expect.written(
        "log.txt",
        `
Before
After FAILED
`,
      ),
    ),
  ],
});
