import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "each scenario plays on its story, each step a step of it, a failing step failing it and its test",
  files: project({
    "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Primary
    Given the "Primary" story
    Then the button says "Primary"

  Scenario: Failing
    Given the "Secondary" story
    Then the button says "Nope"
    And the button says "Secondary"
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({
        "Button > Primary": { state: "passed", line: 6 },
        "Button > Failing": {
          state: "failed",
          line: 10,
          error: "expected 'Secondary' to be 'Nope'",
        },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "button-feature-button--primary": {
          status: "passed",
          steps: [
            '✓ Given the stories of "src/Button.stories.ts"',
            '✓ Given the "Primary" story',
            '✓ Then the button says "Primary"',
          ],
        },
        "button-feature-button--failing": {
          status: "failed",
          steps: [
            '✓ Given the stories of "src/Button.stories.ts"',
            '✓ Given the "Secondary" story',
            '✗ Then the button says "Nope"',
          ],
          error: "expected 'Secondary' to be 'Nope'",
        },
      }),
    ),
  ],
});
