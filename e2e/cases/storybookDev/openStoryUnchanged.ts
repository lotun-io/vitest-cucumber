import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { buttonFeature, pressed, pressedStory, project } from "./_meta.ts";

/** Another feature on the button's stories, `label` its label: a scenario on the Secondary story. */
const otherFeature = (label: string) => `
Feature: ${label}

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Other
    Given the "Secondary" story
    Then the button says "Secondary"
`;

export default testCase({
  name: "a feature out of date whose stories module is the same: its open story isn't rendered again",
  // The button feature's plan reads the other features' labels on its stories file (two of one
  // label are an error): another's label saved makes it out of date, and its stories module is
  // made again, the same. Neither its module is reloaded nor the index told of it: the open story
  // isn't played again (the index told of the other feature, Storybook finds it unchanged).
  files: project({
    "features/button.feature": buttonFeature(),
    "features/other.feature": otherFeature("Other button"),
  }),
  expect: [
    expect.storybook.ui.dev(
      expect.openStory(pressedStory, { story: pressed("Primary") }),
    ),
  ],
  watch: [
    {
      file: "features/other.feature",
      text: otherFeature("Another button"),
      expect: [
        expect.storybook.ui.dev(
          expect.openStory(pressedStory, {
            story: pressed("Primary"),
            plays: 0,
          }),
        ),
      ],
    },
  ],
});
