// Steps any story's scenario can use: Storybook has rendered the story when its steps run (unless
// unmounted: a step mounts it), so steps drive it through its context (`world.story`).
import { When } from "@lotun/vitest-cucumber";
import { createElement } from "react";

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

// An unmounted story's mount (`Given the unmounted "Empty" story`): its component with the story's
// args and the scenario's own over them, as JSON (React's `mount` renders the element it's given
// instead of the story). A function arg, a spy among them, comes from the story's args.
When("I mount the story with the args:", async (world, { docString }) => {
  const { mount, component, args } = world.story;
  if (!component) {
    throw new Error("The story has no component to mount");
  }
  await mount(createElement(component, { ...args, ...JSON.parse(docString?.content ?? "{}") }));
});
