import { getCurrentStory, storybookExtension } from "@lotun/storybook-cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";
import type { StoryContext } from "@storybook/react-vite";

/** The running story's context. */
const currentStory = (): StoryContext => {
  const story = getCurrentStory<StoryContext>();
  if (!story) {
    throw new Error("No story is running");
  }
  return story;
};

export const support = defineSupport()
  .world(() => ({
    // … the rest of your World
    /** Aborted as Vitest cancels the scenario's test, or as Storybook tears its story down. */
    get signal(): AbortSignal {
      return currentStory().abortSignal;
    },
  }))
  .extend(storybookExtension); // the Storybook steps' placeholders
