// AfterAll in Storybook's own UI, as Storybook sets its annotations up again under a scenario that runs:
// it's cancelled, and its After hooks run before AfterAll closes the context they use. A case's saves come
// once the page holds still, so the story plays a second time by itself (as the panel's rerun does), which waits
// until it's cancelled.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import {
  hooksProject,
  layoutModule,
  pressedStory,
  supportWithHooks,
} from "./_meta.ts";

export default testCase({
  name: "a scenario running as Storybook sets its annotations up again: its After hooks have the context still open, then AfterAll closes it",
  files: {
    // `console.error`: the console check reads a page's errors and groups.
    ...hooksProject(`
import { addons } from "storybook/preview-api";
import { After, AfterAll, Before } from "../support/api.ts";

let plays = 0;

Before({ timeout: 60_000 }, async ({ signal }) => {
  plays += 1;
  if (plays === 1) {
    const channel = addons.getChannel();
    channel.once("storyFinished", ({ storyId }) => {
      channel.emit("forceRemount", { storyId });
    });
  }
  if (plays === 2) {
    await new Promise((resolve) => {
      signal.addEventListener("abort", resolve);
    });
  }
});

After(({ world, result }) => {
  console.error(\`After \${result.status}, \${world.context.open ? "open" : "closed"}\`);
});

AfterAll(({ context }) => {
  context.open = false;
  console.error("AfterAll closed it");
});
`),
    "features/support/api.ts": supportWithHooks
      .replace("Before, BeforeAll", "Before, After, BeforeAll")
      .replace(
        ".world(({ extensions }) => ({",
        `.context(() => ({ open: true })).world(({ context, extensions }) => ({
    context,`,
      ),
  },
  expect: [
    expect.storybook.ui.dev(
      expect.openStory(pressedStory, { console: "After PASSED, open" }),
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
After SKIPPED, open
AbortError: signal is aborted without reason
AfterAll closed it
After PASSED, open
`,
          }),
        ),
      ],
    },
  ],
});
