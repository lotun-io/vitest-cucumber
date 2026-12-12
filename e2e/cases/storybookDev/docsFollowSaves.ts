import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { docsPages } from "../configs.ts";
import { buttonFeature, project } from "./_meta.ts";

/** The button feature (`buttonFeature`) as its docs page draws it. */
const drawn = (story = "Primary", name = "Button") => `
{keyword:Feature}: ${name}

  {keyword:Background}:
    {keyword:Given }the stories of "src/Button.stories.ts"

  {keyword:Scenario}: Pressed
    {keyword:Given }the "${story}" story
    {keyword:Then }the button says "${story}"
`;

export default testCase({
  name: "an open docs page follows its features without a reload: a feature saved, added, deleted",
  config: docsPages,
  files: project({ "features/button.feature": buttonFeature() }),
  expect: [expect.storybook.ui.dev(expect.docs("button--docs", [drawn()]))],
  watch: [
    {
      file: "features/button.feature",
      text: buttonFeature("Secondary"),
      expect: [
        expect.storybook.ui.dev(
          expect.docs("button--docs", [drawn("Secondary")]),
        ),
      ],
    },
    {
      file: "features/more.feature",
      text: buttonFeature().replace("Feature: Button", "Feature: More"),
      expect: [
        expect.storybook.ui.dev(
          expect.docs("button--docs", [
            drawn("Secondary"),
            drawn("Primary", "More"),
          ]),
        ),
      ],
    },
    {
      file: "features/more.feature",
      expect: [
        expect.storybook.ui.dev(
          expect.docs("button--docs", [drawn("Secondary")]),
        ),
      ],
    },
  ],
});
