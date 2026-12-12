import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { linksError, project } from "./_meta.ts";

/** The error features/gone.feature fails with. */
const error = `${linksError}
  - the stories file "./Gone.stories.ts" doesn't exist (looked for features/Gone.stories.ts)
    features/gone.feature:4:5`;

export default testCase({
  name: "a stories file that doesn't exist fails its feature at the stories file step",
  files: project({
    "features/gone.feature": `
Feature: Gone

  Background:
    Given the stories of "./Gone.stories.ts"

  Scenario: Primary
    Given the "Primary" story
    Then the button says "Primary"
`,
  }),
  expect: [
    expect.vitest(
      expect.fileError("features/gone.feature", linksError),
      expect.output(`Error: the stories file "./Gone.stories.ts" doesn't exist (looked for features/Gone.stories.ts)
 ❯ features/gone.feature:4:5
`),
    ),
    expect.storybook.ui.build(expect.buildFailed(error)),
    expect.storybook.ui.dev(expect.indexFailed(error)),
  ],
});
