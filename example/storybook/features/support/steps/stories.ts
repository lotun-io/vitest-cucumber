// The Storybook steps: the feature's stories file (in its Background), and each scenario's story
// (rendered before its steps, or unmounted: a step mounts it), each in quotes in the feature. Their
// code does nothing: the addon reads their expressions, with its placeholders (`world.ts` extends
// the support with them), to link each scenario to its story before anything runs. Then the step
// that mounts an unmounted story.
import { Given, When } from "@lotun/vitest-cucumber";
import { createElement } from "react";

Given("the stories of {storybook:storiesFile}", () => {});
Given("the {storybook:story} story", () => {});
Given("the unmounted {storybook:storyUnmounted} story", () => {});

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
