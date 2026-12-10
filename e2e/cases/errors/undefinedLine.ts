import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { steps } from "./_meta.ts";

export default testCase({
  name: "an undefined step's error is at its line",
  files: {
    "features/steps/steps.ts": steps,
    "features/undefined.feature": `
Feature: Undefined

  Scenario: Nobody defined it
    Given the total is 3
    And a step nobody defined
`,
  },
  expect: [
    expect.vitest(expect.output("❯ features/undefined.feature:5:5\n")),
    expect.storybook.build(
      expect.skipped("a static build's frames are its built assets'"),
    ),
    expect.storybook.dev(
      expect.skipped(
        "an error's frames are Vitest's output, a story shows its message",
      ),
    ),
  ],
});
