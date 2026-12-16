// Steps any story's scenario can use: Storybook has rendered the story when its steps run, so
// steps drive it through its context (`world.story`).
import { When } from "@lotun/vitest-cucumber";

/** Each button's test id, by its label (the features' words). */
const buttonIds: Record<string, string> = {
  "Check out": "cart-checkout",
};

/** The test id of the button labelled `name`. */
export const buttonId = (name: string) => {
  const id = buttonIds[name];
  if (id === undefined) {
    throw new Error(`No button is labelled "${name}"`);
  }
  return id;
};

When("I click the {string} button", async (world, name) => {
  const { canvas, userEvent } = world.story;
  await userEvent.click(canvas.getByTestId(buttonId(name)));
});

