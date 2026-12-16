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

/**
 * Each scenario's World: its `story` is the running story's context. The Storybook steps'
 * placeholders (`{storybook:story}`, …) are the addon's extension's.
 */
export const support = defineSupport()
  .world(() => ({
    get story(): StoryContext {
      return currentStory();
    },
  }))
  .extend(storybookExtension);

// The World's type for every step and hook, imported from `@lotun/vitest-cucumber`.
declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
