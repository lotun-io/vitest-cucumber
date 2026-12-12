import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { linksError, project } from "./_meta.ts";

/** The error features/typo.feature fails with. */
const error = `${linksError}
  - src/Button.stories.ts has no story "Primery" (it has Primary, Secondary)
    features/typo.feature:7:5`;

export default testCase({
  name: "a story its stories file doesn't have fails its feature at the story step, naming the ones it has",
  files: project({
    "features/typo.feature": `
Feature: Typo

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: A typo
    Given the "Primery" story
    Then the button says "Primary"
`,
  }),
  expect: [
    expect.vitest(
      expect.fileError("features/typo.feature", linksError),
      expect.output(`Error: src/Button.stories.ts has no story "Primery" (it has Primary, Secondary)
 ❯ features/typo.feature:7:5
`),
    ),
    expect.storybook.ui.build(expect.buildFailed(error)),
    expect.storybook.ui.dev(expect.indexFailed(error)),
  ],
});
