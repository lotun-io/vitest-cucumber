import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a story test's tags are its meta's, its story's, then its scenario's, without Storybook's built-in ones; @tag(!test) skips it",
  files: project({
    "src/Tagged.stories.ts": `
import { createElement } from "react";
import { Button } from "./Button.ts";

export default {
  title: "Tagged",
  tags: ["ui"],
  render: (args: { label: string }) => createElement(Button, args),
};

export const Primary = { args: { label: "Primary" }, tags: ["primary"] };
`,
    "features/tagged.feature": `
@feature
Feature: Tagged

  Background:
    Given the stories of "src/Tagged.stories.ts"

  @tag(dev) @own
  Scenario: Tagged
    Given the "Primary" story
    Then the button says "Primary"

  @tag(!test)
  Scenario: Not a story test
    Given the "Primary" story
    Then the button says "Primary"
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({
        "Tagged > Tagged": {
          state: "passed",
          line: 8,
          tags: ["ui", "primary", "@feature", "@own"],
        },
        "Tagged > Not a story test": {
          state: "skipped",
          line: 13,
          tags: ["ui", "primary", "@feature"],
        },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "tagged-feature-tagged--tagged": {
          status: "passed",
          tags: ["dev", "test", "ui", "primary", "@feature", "@own"],
          steps: [
            '✓ Given the stories of "src/Tagged.stories.ts"',
            '✓ Given the "Primary" story',
            '✓ Then the button says "Primary"',
          ],
        },
        "tagged-feature-tagged--not-a-story-test": {
          status: "passed",
          tags: ["dev", "ui", "primary", "@feature"],
          steps: [
            '✓ Given the stories of "src/Tagged.stories.ts"',
            '✓ Given the "Primary" story',
            '✓ Then the button says "Primary"',
          ],
        },
      }),
    ),
  ],
});
