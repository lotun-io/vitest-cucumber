import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

/** The error features/untitled.feature fails with. */
const error = `[@lotun/storybook-cucumber] feature file can't be linked to stories
  - src/Untitled.stories.ts has no title, give its meta a "title" or match the file with a pattern in Storybook's "stories"
    features/untitled.feature:4`;

export default testCase({
  name: "a stories file without a title Storybook's stories globs don't match fails its feature at the stories file step",
  files: project({
    "src/Untitled.stories.ts": `
import { createElement } from "react";
import { Button } from "./Button.ts";

export default {
  render: (args: { label: string }) => createElement(Button, args),
};

export const Primary = { args: { label: "Primary" } };
`,
    "features/untitled.feature": `
Feature: Untitled

  Background:
    Given the stories of "src/Untitled.stories.ts"

  Scenario: Primary
    Given the "Primary" story
`,
  }),
  expect: [
    expect.vitest(expect.fileError("features/untitled.feature", error)),
    expect.storybook.build(expect.buildFailed(error)),
  ],
});
