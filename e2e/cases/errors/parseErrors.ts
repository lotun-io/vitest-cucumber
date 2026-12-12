import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule, steps } from "./_meta.ts";

export default testCase({
  name: "a feature file that doesn't parse is its error, a list without a frame, each parse error a member at its place",
  files: {
    "features/support/expect.ts": expectModule,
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
    expect.vitest(
      expect.tests({}),
      expect.fileError(
        "features/broken.feature",
        "[@lotun/vitest-cucumber] features/broken.feature can't be parsed",
      ),
      expect.output(
        "Error: expected: #EOF, #TableRow, #DocStringSeparator, #StepLine, #TagLine, #ExamplesLine, #ScenarioLine, #RuleLine, #Comment, #Empty, got 'Whne I add 2 apples'\n ❯ features/broken.feature:5:5\n",
      ),
      expect.output("      5|     Whne I add 2 apples\n       |     ^"),
      expect.output(
        "Error: expected: #EOF, #TableRow, #DocStringSeparator, #StepLine, #TagLine, #ExamplesLine, #ScenarioLine, #RuleLine, #Comment, #Empty, got 'Thne the total is 3'\n ❯ features/broken.feature:9:5\n",
      ),
      expect.outputWithout("❯ features/broken.feature:1"),
    ),
    expect.storybook.ui.build(
      expect.buildFailed(
        [
          "[@lotun/vitest-cucumber] features/broken.feature can't be parsed",
          "  - expected: #EOF, #TableRow, #DocStringSeparator, #StepLine, #TagLine, #ExamplesLine, #ScenarioLine, #RuleLine, #Comment, #Empty, got 'Whne I add 2 apples'",
          "    features/broken.feature:5:5",
          "  - expected: #EOF, #TableRow, #DocStringSeparator, #StepLine, #TagLine, #ExamplesLine, #ScenarioLine, #RuleLine, #Comment, #Empty, got 'Thne the total is 3'",
          "    features/broken.feature:9:5",
        ].join("\n"),
      ),
    ),
    expect.storybook.ui.dev(
      expect.indexFailed(
        [
          "[@lotun/vitest-cucumber] features/broken.feature can't be parsed",
          "  - expected: #EOF, #TableRow, #DocStringSeparator, #StepLine, #TagLine, #ExamplesLine, #ScenarioLine, #RuleLine, #Comment, #Empty, got 'Whne I add 2 apples'",
          "    features/broken.feature:5:5",
          "  - expected: #EOF, #TableRow, #DocStringSeparator, #StepLine, #TagLine, #ExamplesLine, #ScenarioLine, #RuleLine, #Comment, #Empty, got 'Thne the total is 3'",
          "    features/broken.feature:9:5",
        ].join("\n"),
      ),
    ),
  ],
});
