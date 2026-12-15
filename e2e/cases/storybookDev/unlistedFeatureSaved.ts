import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { buttonFeature, pressed, pressedStory, project } from "./_meta.ts";

export default testCase({
  name: "a feature file Storybook doesn't list, saved: none of its stories, so a listed feature with its label and stories file still plays",
  // `node/button.feature` is outside the project's `stories` (`features/**/*.feature`): node or
  // browser mode's. The dev server's watcher reports it all the same; linked, it would refuse the
  // listed one (one label per stories file).
  files: project({
    "features/button.feature": buttonFeature(),
    "node/button.feature": buttonFeature("Secondary"),
  }),
  expect: [
    expect.storybook.ui.dev(
      expect.stories({ [pressedStory]: pressed("Primary") }),
    ),
  ],
  watch: [
    {
      file: "node/button.feature",
      text: buttonFeature("Primary"),
      expect: [
        expect.storybook.ui.dev(
          expect.stories({ [pressedStory]: pressed("Primary") }),
        ),
      ],
    },
  ],
});
