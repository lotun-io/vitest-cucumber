import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "an outline's examples, each on the story its row names, and a rule's scenarios are story tests",
  files: project({
    "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario Outline: Labels <story>
    Given the "<story>" story
    Then the button says "<story>"

    Examples:
      | story     |
      | Primary   |
      | Secondary |

  Rule: Ruled

    Scenario: In a rule
      Given the "Secondary" story
      Then the button says "Secondary"
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({
        "Button > Labels <story> > Labels Primary": {
          state: "passed",
          line: 12,
        },
        "Button > Labels <story> > Labels Secondary": {
          state: "passed",
          line: 13,
        },
        "Button > Ruled > In a rule": { state: "passed", line: 17 },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "button-feature-button--labels-primary": {
          status: "passed",
          steps: [
            '✓ Given the stories of "src/Button.stories.ts"',
            '✓ Given the "Primary" story',
            '✓ Then the button says "Primary"',
          ],
        },
        "button-feature-button--labels-secondary": {
          status: "passed",
          steps: [
            '✓ Given the stories of "src/Button.stories.ts"',
            '✓ Given the "Secondary" story',
            '✓ Then the button says "Secondary"',
          ],
        },
        "button-feature-button--ruled-in-a-rule": {
          status: "passed",
          steps: [
            '✓ Given the stories of "src/Button.stories.ts"',
            '✓ Given the "Secondary" story',
            '✓ Then the button says "Secondary"',
          ],
        },
      }),
    ),
  ],
});
