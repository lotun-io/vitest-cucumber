import { getCurrentStory } from "@lotun/storybook-cucumber";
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

/** Each scenario's World: its `story` is the running story's context. */
export const support = defineSupport({
  world: () => ({
    get story(): StoryContext {
      return currentStory();
    },
  }),
});

// The World's type for every step and hook, imported from `@lotun/vitest-cucumber`.
declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
