import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { plainCucumber } from "../configs.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a plain cucumber() in the project's Vitest config, or in the Vite config Storybook reads, steps aside for the addon's",
  config: plainCucumber,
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
    expect.vitest(
      expect.tests({ "Button > Primary": { state: "passed", line: 6 } }),
      expect.output("runs with the addon's options from .storybook/main.ts,"),
      expect.output("the cucumber() in the Vitest config isn't used"),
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
      }),
    ),
  ],
});
