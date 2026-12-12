import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { buttonFeature, buttonStories, pressed, project } from "./_meta.ts";

export default testCase({
  name: "a stories file saved: its story renamed fails the feature naming it, which, saved naming the new one, plays it",
  files: project({ "features/button.feature": buttonFeature() }),
  expect: [
    expect.storybook.ui.dev(
      expect.stories({ "button-feature-button--pressed": pressed("Primary") }),
    ),
  ],
  watch: [
    {
      file: "src/Button.stories.ts",
      text: buttonStories.replace(
        'export const Primary = { args: { label: "Primary" } };',
        'export const Main = { args: { label: "Main" } };',
      ),
      expect: [
        expect.storybook.ui.dev(
          expect.indexFailed(
            'src/Button.stories.ts has no story "Primary" (it has Main, Secondary)',
          ),
        ),
      ],
    },
    {
      file: "features/button.feature",
      text: buttonFeature("Main"),
      expect: [
        expect.storybook.ui.dev(
          expect.stories({ "button-feature-button--pressed": pressed("Main") }),
        ),
      ],
    },
  ],
});
