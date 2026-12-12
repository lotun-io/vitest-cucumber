import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { buttonFeature, pressed, project } from "./_meta.ts";

export default testCase({
  name: "a feature saved plays its new steps, a feature added is indexed and plays, deleted it's gone",
  files: project({ "features/button.feature": buttonFeature() }),
  expect: [
    expect.storybook.ui.dev(
      expect.stories({ "button-feature-button--pressed": pressed("Primary") }),
    ),
  ],
  watch: [
    {
      file: "features/button.feature",
      text: buttonFeature("Secondary"),
      expect: [
        expect.storybook.ui.dev(
          expect.stories({
            "button-feature-button--pressed": pressed("Secondary"),
          }),
        ),
      ],
    },
    {
      file: "features/other.feature",
      text: buttonFeature("Primary").replace(
        "Feature: Button",
        "Feature: Other",
      ),
      expect: [
        expect.storybook.ui.dev(
          expect.stories({
            "button-feature-button--pressed": pressed("Secondary"),
            "button-feature-other--pressed": pressed("Primary"),
          }),
        ),
      ],
    },
    {
      file: "features/other.feature",
      expect: [
        expect.storybook.ui.dev(
          expect.stories({
            "button-feature-button--pressed": pressed("Secondary"),
          }),
        ),
      ],
    },
  ],
});
