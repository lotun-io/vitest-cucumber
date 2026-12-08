import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: 'a stories file starting with "./" or "../" is from its feature\'s folder',
  files: project({
    "features/ui/button.feature": `
Feature: Button

  Background:
    Given the stories of "../../src/Button.stories.ts"

  Scenario: Primary
    Given the "Primary" story
    Then the button says "Primary"
`,
    "features/label/Label.stories.ts": `
import { createElement } from "react";
import { Button } from "../../src/Button.ts";

export default {
  title: "Label",
  render: (args: { label: string }) => createElement(Button, args),
};

export const Secondary = { args: { label: "Secondary" } };
`,
    "features/label/label.feature": `
Feature: Label

  Background:
    Given the stories of "./Label.stories.ts"

  Scenario: Secondary
    Given the "Secondary" story
    Then the button says "Secondary"
`,
  }),
  expect: [
    expect.vitest(
      expect.tests({
        "Button > Primary": { state: "passed", line: 6 },
        "Label > Secondary": { state: "passed", line: 6 },
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "button-feature-button--primary": {
          status: "passed",
          steps: [
            '✓ Given the stories of "../../src/Button.stories.ts"',
            '✓ Given the "Primary" story',
            '✓ Then the button says "Primary"',
          ],
        },
        "label-feature-label--secondary": {
          status: "passed",
          steps: [
            '✓ Given the stories of "./Label.stories.ts"',
            '✓ Given the "Secondary" story',
            '✓ Then the button says "Secondary"',
          ],
        },
      }),
    ),
  ],
});
