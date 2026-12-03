import { testCase } from "../../utils/cases.ts";
import { output, testError } from "../../utils/expect/index.ts";
import { steps } from "./_meta.ts";

export default testCase({
  name: "a pending step's error is its text at its line, then cucumber's summary with its definition",
  files: {
    "features/steps/steps.ts": steps,
    "features/pending.feature": `
Feature: Pending

  Scenario: Not done
    Given the total is 3
    And a step that isn't done
`,
  },
  expect: [
    testError(
      "Pending > Not done",
      `And a step that isn't done

Pending steps:
  And a step that isn't done # features/steps/steps.ts:27`,
    ),
    output("❯ features/pending.feature:5:5\n"),
  ],
});
