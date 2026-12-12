import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { hooksProject, layoutModule, pressedStory } from "./_meta.ts";

export default testCase({
  name: "an open story's page runs AfterAll, then BeforeAll again, as Storybook sets its annotations up again",
  // `console.error`: the console check reads a page's errors and groups.
  files: hooksProject(`
import { AfterAll, BeforeAll } from "../support/api.ts";

BeforeAll(() => {
  console.error("BeforeAll ran");
});

AfterAll(() => {
  console.error("AfterAll ran");
});
`),
  expect: [
    expect.storybook.ui.dev(
      expect.openStory(pressedStory, { console: "BeforeAll ran" }),
    ),
  ],
  watch: [
    {
      // A module the preview config imports: a hot update of Storybook's annotations, no reload.
      file: "src/layout.ts",
      text: layoutModule("centered"),
      expect: [
        expect.storybook.ui.dev(
          expect.openStory(pressedStory, {
            console: `
AfterAll ran
BeforeAll ran
`,
          }),
        ),
      ],
    },
  ],
});
