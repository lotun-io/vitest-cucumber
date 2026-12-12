import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { buttonFeature, pressed, project } from "./_meta.ts";

/** The project's Storybook steps, the story step's text `storyStep`. */
const storybookSteps = (storyStep: string) => `
import { Given } from "../support/api.ts";

Given("the stories of {storybook:storiesFile}", () => {});
Given("${storyStep}", () => {});
`;

export default testCase({
  name: "a Storybook step saved: the features using the old one can't be linked, saved with the new one they play",
  files: project({
    "features/steps/storybook.ts": storybookSteps(
      "the {storybook:story} story",
    ),
    "features/button.feature": buttonFeature(),
  }),
  expect: [
    expect.storybook.ui.dev(
      expect.stories({ "button-feature-button--pressed": pressed("Primary") }),
    ),
  ],
  watch: [
    {
      file: "features/steps/storybook.ts",
      text: storybookSteps("the story {storybook:story}"),
      expect: [
        expect.storybook.ui.dev(
          expect.indexFailed(
            'the scenario "Pressed" names no story, add a story step',
          ),
        ),
      ],
    },
    {
      file: "features/button.feature",
      text: buttonFeature().replace(
        'Given the "Primary" story',
        'Given the story "Primary"',
      ),
      expect: [
        expect.storybook.ui.dev(
          expect.stories({
            "button-feature-button--pressed": {
              status: "passed",
              steps: [
                '✓ Given the stories of "src/Button.stories.ts"',
                '✓ Given the story "Primary"',
                '✓ Then the button says "Primary"',
              ],
            },
          }),
        ),
      ],
    },
  ],
});
