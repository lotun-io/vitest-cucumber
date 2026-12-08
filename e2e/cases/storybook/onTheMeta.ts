import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: 'a scenario on the "default" story runs on the stories file\'s meta',
  files: project({
    "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: The meta
    Given the "default" story
    Then the button says "Button"
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({ "Button > The meta": { state: "passed", line: 6 } }),
    ),
    expect.storybook.ui(
      expect.stories({
        "button-feature-button--the-meta": {
          status: "passed",
          steps: [
            '✓ Given the stories of "src/Button.stories.ts"',
            '✓ Given the "default" story',
            '✓ Then the button says "Button"',
          ],
        },
      }),
    ),
  ],
});
