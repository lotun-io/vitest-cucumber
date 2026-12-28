import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { hooksProject, layoutModule, pressedStory } from "./_meta.ts";

export default testCase({
  name: "an AfterAll hook that fails in an open story's page: its error in a console group, then Storybook's own log of it, the AfterAll hook after it not run",
  files: hooksProject(`
import { AfterAll } from "../support/api.ts";

AfterAll(() => {
  console.error("the first AfterAll hook ran");
});

AfterAll(() => {
  throw new TypeError("the second AfterAll hook failed");
});
`),
  expect: [expect.storybook.ui.dev(expect.openStory(pressedStory))],
  watch: [
    {
      file: "src/layout.ts",
      text: layoutModule("centered"),
      expect: [
        expect.storybook.ui.dev(
          expect.openStory(pressedStory, {
            console: `
▼ AfterAll
  TypeError: the second AfterAll hook failed
Error in beforeAll hook:
TypeError: the second AfterAll hook failed
`,
          }),
        ),
      ],
    },
  ],
});
