import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "an ambiguous step fails its test and its story naming each definition it matches: its source line, in a build the built asset's",
  files: project({
    "features/steps/ambiguous.ts": `
import { Then } from "../support/api.ts";

Then("an ambiguous step", () => {});
Then(/^an ambiguous (step)$/, () => {});
`,
    "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Ambiguous
    Given the "Primary" story
    Then an ambiguous step
`,
  }),
  expect: [
    expect.vitest(
      expect.testError(
        "Button > Ambiguous",
        `Then an ambiguous step

Ambiguous steps:
  Then an ambiguous step
      Multiple matching step definitions found:
        • an ambiguous step # features/steps/ambiguous.ts:3
        • ^an ambiguous (step)$ # features/steps/ambiguous.ts:4`,
      ),
    ),
    expect.storybook.ui.build(
      expect.stories({
        "button-feature-button--ambiguous": {
          status: "failed",
          steps: [
            '✓ Given the stories of "src/Button.stories.ts"',
            '✓ Given the "Primary" story',
          ],
          error:
            /Multiple matching step definitions found:\n {8}• an ambiguous step # assets\/ambiguous-[\w-]+\.js:1\n {8}• \^an ambiguous \(step\)\$ # assets\/ambiguous-[\w-]+\.js:1/,
        },
      }),
    ),
    expect.storybook.ui.dev(
      expect.stories({
        "button-feature-button--ambiguous": {
          status: "failed",
          steps: [
            '✓ Given the stories of "src/Button.stories.ts"',
            '✓ Given the "Primary" story',
          ],
          error: `Multiple matching step definitions found:
        • an ambiguous step # features/steps/ambiguous.ts:3
        • ^an ambiguous (step)$ # features/steps/ambiguous.ts:4`,
        },
      }),
    ),
  ],
});
