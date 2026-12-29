import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "an undefined step fails its test and its story with the summary and its snippet",
  files: project({
    "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Undefined
    Given the "Primary" story
    Then something nobody wrote
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({
        "Button > Undefined": { state: "failed", error: "Undefined steps:" },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "button-feature-button--undefined": {
          status: "failed",
          steps: [
            '✓ Given the stories of "src/Button.stories.ts"',
            '✓ Given the "Primary" story',
          ],
          error: `Then something nobody wrote

Undefined steps:
  Then something nobody wrote

You can implement missing steps with the snippets below:

Then("something nobody wrote", ({ world, scenario }) => {
  // Write code here that turns the phrase above into concrete actions
  return scenario.pending();
});`,
        },
      }),
    ),
  ],
});
