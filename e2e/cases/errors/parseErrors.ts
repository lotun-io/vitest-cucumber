import { testCase } from "../../utils/cases.ts";
import { fileError, outputWithout, tests } from "../../utils/expect/index.ts";
import { steps } from "./_meta.ts";

export default testCase({
  name: "a feature file that doesn't parse is its error: every parse error at its place, no frame",
  files: {
    "features/steps/steps.ts": steps,
    "features/broken.feature": `
Feature: Broken

  Scenario: One
    Given a step that fails
    Whne I add 2 apples

  Scenario: Two
    Given a step that fails
    Thne the total is 3
`,
  },
  expect: [
    tests({}),
    fileError(
      "features/broken.feature",
      [
        "[@lotun/vitest-cucumber] features/broken.feature can't be parsed",
        "  - expected: #EOF, #TableRow, #DocStringSeparator, #StepLine, #TagLine, #ExamplesLine, #ScenarioLine, #RuleLine, #Comment, #Empty, got 'Whne I add 2 apples'",
        "    features/broken.feature:5:5",
        "  - expected: #EOF, #TableRow, #DocStringSeparator, #StepLine, #TagLine, #ExamplesLine, #ScenarioLine, #RuleLine, #Comment, #Empty, got 'Thne the total is 3'",
        "    features/broken.feature:9:5",
      ].join("\n"),
    ),
    // No frame of the module's own (its line 1, read as the feature file's).
    outputWithout("❯ features/broken.feature:1"),
  ],
});
