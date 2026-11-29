// Steps any story's scenario can use: Storybook has rendered the story when its steps run (unless
// unmounted: a step mounts it), so steps drive it through its context (`world.story`).
import { When } from "@cucumber/cucumber";
import { createElement } from "react";
import type { StoryWorld } from "../support/world.ts";

When("I click the {string} button", async (world: StoryWorld, name: string) => {
  const { canvas, userEvent } = world.story;
  await userEvent.click(canvas.getByRole("button", { name }));
});

// An unmounted story's mount (`Given the unmounted "Empty" story`): its component with the story's
// args and the scenario's own over them, as JSON (React's `mount` renders the element it's given
// instead of the story). A function arg, a spy among them, comes from the story's args.
When("I mount the story with the args:", async (world: StoryWorld, json: string) => {
  const { mount, component, args } = world.story;
  if (!component) {
    throw new Error("The story has no component to mount");
  }
  await mount(createElement(component, { ...args, ...JSON.parse(json) }));
});
