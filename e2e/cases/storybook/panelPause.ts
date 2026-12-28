// Storybook's Interactions panel holding a step past its limit (`worker/story.ts`): "start" in the panel
// plays the story again held before its first step, and "end" lets it go on 3 s later. Its `Before` hook
// clicks first, which the panel doesn't hold (`worker/preview/hiddenCall.ts`). The first play's hook ends
// as its `signal` aborts: the second play waits for it. The panel's own events, sent by the hook itself:
// the page has no panel here.
import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { shortTimeout } from "../configs.ts";
import { logModule } from "../logModule.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "a step the Interactions panel holds past its limit has all of it once it goes on, and a hook is never held",
  modes: ["storybook-ui-build", "storybook-ui-dev"],
  config: shortTimeout,
  files: {
    "features/support/log.ts": logModule,
    ...project({
      "features/steps/hooks.ts": `
import { addons } from "storybook/preview-api";
import { After, Before } from "../support/api.ts";
import { log } from "../support/log.ts";

let started = false;
/** When the second play's hook ended: its steps come after it. */
let ended: number | undefined;

Before(async ({ world, signal }) => {
  const { story } = world;
  const from = performance.now();
  await story.userEvent.click(story.canvas.getByRole("button"));
  if (!started) {
    // The first play, left here: "start", then "end" 3 s later.
    started = true;
    const channel = addons.getChannel();
    const storyId = story.id;
    setTimeout(() => channel.emit("storybook/instrumenter/end", { storyId }), 3000);
    // Listening first: "start" aborts it at once.
    const left = new Promise((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason));
    });
    channel.emit("storybook/instrumenter/start", { storyId });
    await left;
  }
  ended = performance.now();
  log(ended - from > 2000 ? "the hook: held" : "the hook: not held");
});
After(() => {
  if (ended !== undefined) {
    log(performance.now() - ended > 2000 ? "the steps: held" : "the steps: not held");
  }
});
`,
      "features/button.feature": `
Feature: Button

  Background:
    Given the stories of "src/Button.stories.ts"

  Scenario: Held
    Given the "Primary" story
    Then the button says "Primary"
`,
    }),
  },
  expect: [
    expect.storybook.ui(
      expect.stories({
        "button-feature-button--held": {
          status: "passed",
          steps: [
            '✓ Given the stories of "src/Button.stories.ts"',
            '✓ Given the "Primary" story',
            '✓ Then the button says "Primary"',
          ],
        },
      }),
      expect.written(
        "log.txt",
        `
the hook: not held
the steps: held
`,
      ),
    ),
  ],
});
