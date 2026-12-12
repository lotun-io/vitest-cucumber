import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { hooksProject, layoutModule, pressedStory } from "./_meta.ts";

export default testCase({
  name: "AfterAll hooks that fail in an open story's page: their errors logged in a group, then Storybook's own log",
  files: hooksProject(`
import { AfterAll } from "../support/api.ts";

AfterAll(() => {
  throw new Error("the first AfterAll hook failed");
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
▼ AggregateError: AfterAll failed with 2 errors
  TypeError: the second AfterAll hook failed
  Error: the first AfterAll hook failed
Error in beforeAll hook:
AggregateError: AfterAll failed with 2 errors
`,
          }),
        ),
      ],
    },
  ],
});
