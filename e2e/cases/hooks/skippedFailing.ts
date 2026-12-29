// A step that throws after it skipped its scenario: the skip decides, its test is skipped with the reason
// alone, and the After hook gets the skip and the error (`result.errors`).
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a step that throws after `scenario.skip()`: its scenario is skipped, its After hook gets both errors",
  files: project(
    `
import { After, Given, log } from "./api.ts";

Given("the stock is checked", ({ scenario }) => {
  try {
    scenario.skip("no stock");
  } catch {
    throw new Error("can't read the stock");
  }
});
After(({ result: { status, errors } }) =>
  log(
    \`After \${status} \${errors.map(({ message }) => message).join(", ")}, \${String(errors[0]?.cause)}\`,
  ),
);
`,
    {
      "features/skipped.feature": `
Feature: Skipped

  Scenario: Then failing
    Given the stock is checked
`,
    },
  ),
  expect: [
    expect.vitest(
      expect.tests({
        "Skipped > Then failing": {
          state: "skipped",
          note: "skipped step: Given the stock is checked (no stock)",
        },
      }),
      expect.outputWithout("can't read the stock"),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-skipped--then-failing": {
          status: "passed",
          steps: [
            "✓ Given the stock is checked",
            "✓ Skipped: skipped step: Given the stock is checked (no stock)",
          ],
        },
      }),
    ),
    expect.all(
      expect.written(
        "log.txt",
        `
After SKIPPED scenario skipped, can't read the stock, no stock
`,
      ),
    ),
  ],
});
