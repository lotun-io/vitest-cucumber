import { getCurrentStory, storybookExtension } from "@lotun/storybook-cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";
import type { StoryContext } from "@storybook/react-vite";

interface World {
  // … the rest of your World
  /** Aborted as Vitest cancels the scenario's test, or as Storybook tears its story down. */
  readonly signal: AbortSignal;
}

export const support = defineSupport()
  .world((): World => {
    // A World is made in its story's play: there always is one.
    const story = getCurrentStory<StoryContext>()!;
    return {
      get signal() {
        return story.abortSignal;
      },
    };
  })
  .extend(storybookExtension); // the Storybook steps' placeholders
