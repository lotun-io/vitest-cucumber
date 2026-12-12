import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { buttonStories, project } from "./_meta.ts";

/** The index's error while the stories file the feature names isn't there. */
const missing =
  'the stories file "src/Later.stories.ts" doesn\'t exist (looked for src/Later.stories.ts)';

export default testCase({
  name: "a stories file added after the feature naming it: the feature, which couldn't be linked, plays on it; deleted, it can't be linked again",
  files: project({
    "features/later.feature": `
Feature: Later

  Background:
    Given the stories of "src/Later.stories.ts"

  Scenario: Pressed
    Given the "Primary" story
    Then the button says "Primary"
`,
  }),
  expect: [expect.storybook.ui.dev(expect.indexFailed(missing))],
  watch: [
    {
      file: "src/Later.stories.ts",
      text: buttonStories.replace('title: "Button"', 'title: "Later"'),
      expect: [
        expect.storybook.ui.dev(
          expect.stories({
            "later-feature-later--pressed": {
              status: "passed",
              steps: [
                '✓ Given the stories of "src/Later.stories.ts"',
                '✓ Given the "Primary" story',
                '✓ Then the button says "Primary"',
              ],
            },
          }),
        ),
      ],
    },
    {
      file: "src/Later.stories.ts",
      expect: [expect.storybook.ui.dev(expect.indexFailed(missing))],
    },
  ],
});
