// A button's steps, any story's scenario can use: Storybook has rendered the story when its steps
// run, so steps drive it through its context (`world.story`).
import { createExtension } from "@lotun/vitest-cucumber";
import { expect } from "storybook/test";
import { story } from "./story.ts";

/** Each button's test id, by its label (the features' words). */
const buttonIds: Record<string, string> = {
  "Check out": "cart-checkout",
};

/** The test id of the button labelled `name`. */
const buttonId = (name: string) => {
  const id = buttonIds[name];
  if (id === undefined) {
    throw new Error(`No button is labelled "${name}"`);
  }
  return id;
};

export const buttons = createExtension((eb) =>
  eb
    // Its World is the story's: `world.story`.
    .extend({ story })
    .world(({ extensions }) => extensions.story)
    .define(({ When, Then }) => {
      When("I click the {string} button", async ({ world }, name) => {
        const { canvas, userEvent } = world.story;
        await userEvent.click(canvas.getByTestId(buttonId(name)));
      });

      Then("the {string} button is disabled", async ({ world }, name) => {
        await expect(world.story.canvas.getByTestId(buttonId(name))).toBeDisabled();
      });
    }),
);
