import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { startedByVitest } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a Storybook that Vitest starts, with its `VITEST`, is Storybook's own: each scenario plays as its story",
  modes: ["storybook-ui-build"],
  config: startedByVitest,
  files: project({
    "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Primary
    Given the "Primary" story
    Then the button says "Primary"
`,
  }),
  expect: [
    expect.storybook.ui.build(
      expect.stories({
        "button-feature-button--primary": {
          status: "passed",
          steps: [
            '✓ Given the stories of "src/Button.stories.ts"',
            '✓ Given the "Primary" story',
            '✓ Then the button says "Primary"',
          ],
        },
      }),
    ),
  ],
});
