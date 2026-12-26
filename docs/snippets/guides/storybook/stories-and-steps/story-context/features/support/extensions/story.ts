import { storybook } from "@lotun/storybook-cucumber";
import { createExtension } from "@lotun/vitest-cucumber";
import type { StoryContext } from "@storybook/react-vite";
import { createElement } from "react";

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
    .define(({ Given, When }) => {
      Given("the stories of {storybook:storiesFile}", () => {});
      Given("the {storybook:story} story", () => {});
      Given("the unmounted {storybook:storyUnmounted} story", () => {});

      When("I mount the story", async ({ world }) => {
        await world.story.mount();
      });

      When("I mount the story with the args:", async ({ world, docString }) => {
        const { mount, component, args } = world.story;
        if (!component) {
          throw new Error("The story has no component to mount");
        }
        const own = JSON.parse(docString?.content ?? "{}");
        await mount(createElement(component, { ...args, ...own }));
      });
    }),
);
