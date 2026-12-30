// Gherkin gives a scenario without steps none of its Background's either: the addon reads what that names itself
// (`packages/storybook-cucumber/src/core/stories/featureLinks.ts`).
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a scenario without steps is the story its Background names, and passes",
  files: project({
    "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"
    And the "Secondary" story

  Scenario: Empty
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({ "Button > Empty": { state: "passed", line: 7 } }),
    ),
    expect.storybook.ui(
      expect.stories({
        "button-feature-button--empty": { status: "passed", steps: [] },
      }),
    ),
  ],
});
