// The context in Storybook's own UI, as Storybook sets its annotations up again in an open page: the
// AfterAll hooks close the one there was, the BeforeAll hooks and the story's scenarios get a new one.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import {
  buttonFeature,
  hooksProject,
  layoutModule,
  pressed,
  pressedStory,
  supportWithHooks,
} from "./_meta.ts";

export default testCase({
  name: "an open story's page makes a new context as Storybook sets its annotations up again: AfterAll closed the one there was",
  files: {
    // `console.error`: the console check reads a page's errors and groups.
    ...hooksProject(`
import { AfterAll, Before, BeforeAll } from "../support/api.ts";

BeforeAll(({ context }) => {
  console.error(context.open ? "BeforeAll, open" : "BeforeAll, closed");
});

Before(({ world }) => {
  if (!world.context.open) {
    throw new Error("the context is closed");
  }
});

AfterAll(({ context }) => {
  context.open = false;
  console.error("AfterAll closed it");
});
`),
    "features/support/api.ts": supportWithHooks.replace(
      ".world(({ extensions }) => ({",
      `.context(() => ({ open: true })).world(({ context, extensions }) => ({
    context,`,
    ),
  },
  expect: [
    expect.storybook.ui.dev(
      expect.openStory(pressedStory, {
        story: pressed("Primary"),
        console: "BeforeAll, open",
      }),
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
AfterAll closed it
BeforeAll, open
`,
          }),
        ),
      ],
    },
    {
      // A scenario on it: played once, with the new context.
      file: "features/button.feature",
      text: buttonFeature("Secondary"),
      expect: [
        expect.storybook.ui.dev(
          expect.openStory(pressedStory, { story: pressed("Secondary") }),
        ),
      ],
    },
  ],
});
