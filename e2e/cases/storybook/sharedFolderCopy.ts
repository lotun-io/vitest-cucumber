import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { sharedFolder } from "../configs.ts";
import { button, buttonStories, storybookSteps, support } from "./_meta.ts";

export default testCase({
  name: "a shared folder with a copy of the addon of its own (a monorepo's package): its support code reads the story from the project's copy, its own never loaded",
  config: sharedFolder,
  files: {
    // The folder's own copy: a page that loads it fails.
    "shared/node_modules/@lotun/storybook-cucumber/package.json": `{
  "name": "@lotun/storybook-cucumber",
  "type": "module",
  "exports": "./index.js"
}
`,
    "shared/node_modules/@lotun/storybook-cucumber/index.js": `
throw new Error("the shared folder's own copy of the addon");
`,
    "shared/api.ts": support,
    "shared/steps.ts": `
import { expect } from "storybook/test";
import { Then } from "./api.ts";

Then("the button says {string}", async ({ world }, label) => {
  await expect(world.story.canvasElement.textContent).toBe(label);
});
`,
    "features/steps/storybook.ts": storybookSteps.replace(
      "../support/api.ts",
      "../../shared/api.ts",
    ),
    "src/Button.ts": button,
    "src/Button.stories.ts": buttonStories,
    "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Says its label
    Given the "Primary" story
    Then the button says "Primary"
`,
  },
  expect: [
    expect.vitest(expect.tests({ "Button > Says its label": "passed" })),
    expect.storybook.ui(
      expect.stories({
        "button-feature-button--says-its-label": {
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
