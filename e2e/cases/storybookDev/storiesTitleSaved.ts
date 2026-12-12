import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { buttonFeature, buttonStories, pressed, project } from "./_meta.ts";

export default testCase({
  name: "a stories file's title saved: its features' stories are under the new one",
  files: project({ "features/button.feature": buttonFeature() }),
  expect: [
    expect.storybook.ui.dev(
      expect.stories({ "button-feature-button--pressed": pressed("Primary") }),
    ),
  ],
  watch: [
    {
      file: "src/Button.stories.ts",
      text: buttonStories.replace('title: "Button"', 'title: "Widgets/Button"'),
      expect: [
        expect.storybook.ui.dev(
          expect.stories({
            "widgets-button-feature-button--pressed": pressed("Primary"),
          }),
        ),
      ],
    },
  ],
});
