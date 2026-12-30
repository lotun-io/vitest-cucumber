import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { buttonFeature, pressedStory, project } from "./_meta.ts";

/** The scenario's steps that are defined from the start. */
const steps = [
  '✓ Given the stories of "src/Button.stories.ts"',
  '✓ Given the "Primary" story',
  '✓ Then the button says "Primary"',
];

export default testCase({
  name: "a support file added while a story is open: its page loads again, with the file's steps",
  files: project({
    "features/button.feature": buttonFeature().replace(
      'Then the button says "Primary"',
      'Then the button says "Primary"\n    And it\'s pressed',
    ),
  }),
  expect: [
    expect.storybook.ui.dev(
      expect.openStory(pressedStory, {
        story: { status: "failed", steps },
        console:
          "▼ Scenario: Pressed\n  Error: And it's pressed\nError: And it's pressed",
      }),
    ),
  ],
  watch: [
    {
      file: "features/steps/pressed.ts",
      text: `
import { Then } from "../support/api.ts";

Then("it's pressed", () => {});
`,
      expect: [
        expect.storybook.ui.dev(
          expect.openStory(pressedStory, {
            reloaded: true,
            story: {
              status: "passed",
              steps: [...steps, "✓ And it's pressed"],
            },
          }),
        ),
      ],
    },
  ],
});
