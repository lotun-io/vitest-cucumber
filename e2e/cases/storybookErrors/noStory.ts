import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { linksError, project } from "./_meta.ts";

/** The error features/broken.feature fails with. */
const error = `${linksError}
  - the scenario "No story" names no story, add a story step (a story of the stories file, or "default" for its meta)
    features/broken.feature:6:3`;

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
      expect.tests({ "Button > Primary": { state: "passed", line: 6 } }),
      expect.fileError("features/broken.feature", linksError),
      expect.output(`Error: the scenario "No story" names no story, add a story step (a story of the stories file, or "default" for its meta)
 ❯ features/broken.feature:6:3
`),
    ),
    expect.storybook.ui.build(expect.buildFailed(error)),
    expect.storybook.ui.dev(expect.indexFailed(error)),
  ],
});
