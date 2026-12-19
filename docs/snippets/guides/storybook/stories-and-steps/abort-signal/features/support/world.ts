import { getCurrentStory, storybookExtension } from "@lotun/storybook-cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";
import type { StoryContext } from "@storybook/react-vite";

interface World {
  // … the rest of your World
  /** Aborted as Vitest cancels the scenario's test, or as Storybook tears its story down. */
  readonly signal: AbortSignal;
}

export const support = defineSupport((sb) =>
  sb({
    world: (): World => {
      // A World is made in its story's play: there always is one.
      const story = getCurrentStory<StoryContext>()!;
      return {
        signal: story.abortSignal,
      };
    },
  })
    // The Storybook steps' placeholders.
    .extend(storybookExtension),
);
