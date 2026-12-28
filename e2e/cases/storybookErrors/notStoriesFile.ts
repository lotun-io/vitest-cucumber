import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { linksError, project } from "./_meta.ts";

/** The error features/noMeta.feature fails with: Storybook's its cause, up to the file's path (in full). */
const error = `${linksError}
  - the stories file "lib/NoMeta.stories.ts" can't be read
    features/noMeta.feature:4:5
    Caused by: NoMetaError: CSF: missing default export`;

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
      expect.output(`Error: the stories file "lib/NoMeta.stories.ts" can't be read
 ❯ features/noMeta.feature:4:5
`),
      expect.output("Caused by: NoMetaError: CSF: missing default export"),
    ),
    expect.storybook.ui.build(expect.buildFailed(error)),
    expect.storybook.ui.dev(expect.indexFailed(error)),
  ],
});
