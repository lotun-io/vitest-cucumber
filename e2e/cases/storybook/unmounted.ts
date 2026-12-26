import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "an unmounted story's steps run before its render, a step mounting it",
  files: project({
    "features/steps/mount.ts": `
import { expect } from "storybook/test";
import { Then, When } from "../support/api.ts";

Then("nothing is rendered", async ({ world }) => {
  await expect(world.story.canvasElement.textContent).toBe("");
});
When("I mount it", async ({ world }) => {
  await world.story.mount();
});
`,
    "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Mounted by a step
    Given the unmounted "Primary" story
    Then nothing is rendered
    When I mount it
    Then the button says "Primary"
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({
        "Button > Mounted by a step": { state: "passed", line: 6 },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "button-feature-button--mounted-by-a-step": {
          status: "passed",
          steps: [
            '✓ Given the stories of "src/Button.stories.ts"',
            '✓ Given the unmounted "Primary" story',
            "✓ Then nothing is rendered",
            "✓ When I mount it",
            '✓ Then the button says "Primary"',
          ],
        },
      }),
    ),
  ],
});
