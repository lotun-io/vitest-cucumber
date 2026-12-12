import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { pressed, project } from "./_meta.ts";

export default testCase({
  name: "a support file added defines its steps in every story, deleted they're undefined again",
  files: project({
    "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Pressed
    Given the "Primary" story
    Then the button says "Primary"
    And it's pressed
`,
  }),
  expect: [
    expect.storybook.ui.dev(
      expect.stories({
        "button-feature-button--pressed": {
          status: "failed",
          steps: [
            '✓ Given the stories of "src/Button.stories.ts"',
            '✓ Given the "Primary" story',
            '✓ Then the button says "Primary"',
          ],
          error: "Undefined steps:\n  And it's pressed",
        },
      }),
    ),
  ],
  watch: [
    {
      file: "features/steps/pressed.ts",
      text: `
import { Then } from "../support/api.ts";

Then("it's pressed", () => {});
`,
      expect: [
        expect.storybook.ui.dev(
          expect.stories({
            "button-feature-button--pressed": {
              ...pressed("Primary"),
              steps: [...pressed("Primary").steps, "✓ And it's pressed"],
            },
          }),
        ),
      ],
    },
    {
      file: "features/steps/pressed.ts",
      expect: [
        expect.storybook.ui.dev(
          expect.stories({
            "button-feature-button--pressed": {
              status: "failed",
              steps: [
                '✓ Given the stories of "src/Button.stories.ts"',
                '✓ Given the "Primary" story',
                '✓ Then the button says "Primary"',
              ],
              error: "Undefined steps:\n  And it's pressed",
            },
          }),
        ),
      ],
    },
  ],
});
