import { getCurrentStory, storybookExtension } from "@lotun/storybook-cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";
import type { StoryContext } from "@storybook/react-vite";

/** Each scenario's World: its story. */
interface World {
  /** The running story's context: its `canvas`, `userEvent`, `args`, … */
  story: StoryContext;
}

// The Storybook steps' placeholders (`{storybook:story}`, …) are the addon's extension's.
export const support = defineSupport((sb) =>
  sb({
    world: (): World => {
      // A World is made in its story's play: there always is one.
      const story = getCurrentStory<StoryContext>()!;
      return { story };
    },
  }).extend(storybookExtension),
);

// The World's type for every step and hook, imported from `@lotun/vitest-cucumber`.
declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
