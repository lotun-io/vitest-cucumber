import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

/** The error features/broken.feature fails with. */
const error = `[@lotun/storybook-cucumber] feature file can't be linked to stories
  - the scenario "No story" names no story, add a story step (a story of the stories file, or "default" for its meta)
    features/broken.feature:6`;

export default testCase({
  name: "a scenario naming no story fails its feature at the scenario, the others running",
  files: project({
    "features/broken.feature": `
Feature: Broken

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: No story
    Then the button says "Primary"
`,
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
      expect.fileError("features/broken.feature", error),
      expect.tests({ "Button > Primary": { state: "passed", line: 6 } }),
    ),
    expect.storybook.build(expect.buildFailed(error)),
  ],
});
