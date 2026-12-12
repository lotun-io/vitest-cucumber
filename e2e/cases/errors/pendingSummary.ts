import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule, steps } from "./_meta.ts";

export default testCase({
  name: "a pending step's error is its text at its line, then cucumber's summary with its definition",
  files: {
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": steps,
    "features/pending.feature": `
Feature: Pending

  Scenario: Not done
    Given the total is 3
    And a step that isn't done
`,
  },
  expect: [
    expect.vitest(
      expect.testError(
        "Pending > Not done",
        `And a step that isn't done

Pending steps:
  And a step that isn't done # features/steps/steps.ts:27`,
      ),
      expect.output("❯ features/pending.feature:5:5\n"),
    ),
    expect.storybook.ui.build(
      expect.stories({
        "empty-feature-pending--not-done": {
          status: "failed",
          steps: ["✓ Given the total is 3", "✓ And a step that isn't done"],
          error:
            /^And a step that isn't done\n\nPending steps:\n  And a step that isn't done # assets\/[\w-]+\.js:\d+$/,
        },
      }),
    ),
    expect.storybook.ui.dev(
      expect.stories({
        "empty-feature-pending--not-done": {
          status: "failed",
          steps: ["✓ Given the total is 3", "✓ And a step that isn't done"],
          error:
            /^And a step that isn't done\n\nPending steps:\n  And a step that isn't done # features\/steps\/steps\.ts:27$/,
        },
      }),
    ),
  ],
});
