import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { linksError, project } from "./_meta.ts";

/** The error features/unlisted.feature fails with. */
const error = `${linksError}
  - lib/Unlisted.stories.ts isn't one of Storybook's stories, match it with a pattern in Storybook's "stories"
    features/unlisted.feature:4:5`;

export default testCase({
  name: "a stories file Storybook's stories globs don't match fails its feature at the stories file step, a title of its own or not",
  files: project({
    "lib/Unlisted.stories.ts": `
import { createElement } from "react";
import { Button } from "../src/Button.ts";

export default {
  title: "Unlisted",
  render: (args: { label: string }) => createElement(Button, args),
};

export const Primary = { args: { label: "Primary" } };
`,
    "features/unlisted.feature": `
Feature: Unlisted

  Background:
    Given the stories of "lib/Unlisted.stories.ts"

  Scenario: Primary
    Given the "Primary" story
`,
  }),
  expect: [
    expect.vitest(
      expect.fileError("features/unlisted.feature", linksError),
      expect.output(`Error: lib/Unlisted.stories.ts isn't one of Storybook's stories, match it with a pattern in Storybook's "stories"
 ❯ features/unlisted.feature:4:5
`),
    ),
    expect.storybook.ui.build(expect.buildFailed(error)),
    expect.storybook.ui.dev(expect.indexFailed(error)),
  ],
});
