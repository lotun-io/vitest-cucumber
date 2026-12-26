import { storybook } from "@lotun/storybook-cucumber";
import { createExtension } from "@lotun/vitest-cucumber";
import type { StoryContext } from "@storybook/react-vite";

/** Each scenario's World: its story. */
interface World {
  /** The running story's context: its `canvas`, `userEvent`, `args`, … */
  story: StoryContext;
}

export const story = createExtension((eb) =>
  eb
    // The addon's placeholders (`{storybook:story}`, …) and the running story.
    .extend({ storybook })
    .world(({ extensions }): World => ({
      story: extensions.storybook.story<StoryContext>(),
    }))
    .define(({ Given }) => {
      Given("the stories of {storybook:storiesFile}", () => {});
      Given("the {storybook:story} story", () => {});
    }),
);
