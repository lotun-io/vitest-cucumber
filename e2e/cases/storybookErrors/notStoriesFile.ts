import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { linksError, project } from "./_meta.ts";

/** The error features/noMeta.feature fails with. */
const error = `${linksError}
  - lib/NoMeta.stories.ts can't be read as a stories file (CSF: missing default export lib/NoMeta.stories.ts (line 1, col 0))
    features/noMeta.feature:4:5`;

export default testCase({
  name: "a stories file Storybook can't read as one fails its feature at the stories file step (outside Storybook's stories globs: Storybook would refuse it itself)",
  files: project({
    "lib/NoMeta.stories.ts": `
export const Primary = { args: { label: "Primary" } };
`,
    "features/noMeta.feature": `
Feature: No meta

  Background:
    Given the stories of "lib/NoMeta.stories.ts"

  Scenario: Primary
    Given the "Primary" story
`,
  }),
  expect: [
    expect.vitest(
      expect.fileError("features/noMeta.feature", linksError),
      expect.output(`Error: lib/NoMeta.stories.ts can't be read as a stories file (CSF: missing default export lib/NoMeta.stories.ts (line 1, col 0))
 ❯ features/noMeta.feature:4:5
`),
    ),
    expect.storybook.ui.build(expect.buildFailed(error)),
    expect.storybook.ui.dev(expect.indexFailed(error)),
  ],
});
