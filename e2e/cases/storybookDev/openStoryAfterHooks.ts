// The After hooks in Storybook's own UI: they run in the story's play, right after its steps, once per
// play: saving the feature plays it again and runs none for the play before.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import {
  buttonFeature,
  pressed,
  pressedStory,
  project,
  supportWithHooks,
} from "./_meta.ts";

export default testCase({
  name: "an open story's After hooks run as its steps end, once per play, its feature saved playing it again",
  files: project({
    "features/support/api.ts": supportWithHooks.replace(
      "Before, BeforeAll",
      "Before, After, BeforeAll",
    ),
    // `console.error`: the console check reads a page's errors and groups.
    "features/steps/hooks.ts": `
import { After, Before } from "../support/api.ts";

Before(({ world }) => {
  console.error(\`Before \${String(world.story.args.label)}\`);
});
After(({ world, result }) => {
  console.error(\`After \${String(world.story.args.label)} \${String(result?.status)}\`);
});
`,
    "features/button.feature": buttonFeature(),
  }),
  expect: [
    expect.storybook.ui.dev(
      expect.openStory(pressedStory, {
        story: pressed("Primary"),
        console: `
Before Primary
After Primary PASSED
`,
      }),
    ),
  ],
  watch: [
    {
      file: "features/button.feature",
      text: buttonFeature("Secondary"),
      expect: [
        expect.storybook.ui.dev(
          expect.openStory(pressedStory, {
            story: pressed("Secondary"),
            console: `
Before Secondary
After Secondary PASSED
`,
          }),
        ),
      ],
    },
  ],
});
