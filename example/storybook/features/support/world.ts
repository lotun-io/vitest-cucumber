import { story } from "@lotun/storybook-cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";
import type { StoryContext } from "@storybook/react-vite";

/** Each scenario's World: its `story` is the running story's context. */
export const support = defineSupport({
  world: () => ({
    get story() {
      return story<StoryContext>();
    },
  }),
});

// The World's type for every step and hook, imported from `@lotun/vitest-cucumber`.
declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
