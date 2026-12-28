import { meta } from "../../utils/cases.ts";

export default meta({
  description:
    "Story tests and the built preview: a feature names its stories file in its Background and a story\nin each scenario (the Storybook steps, the project's own), and each scenario runs as its story's\ntest and plays as its story, on the story, its steps reaching it as the World's\n`story` (`extensions.storybook.story<StoryContext>()` in the World's maker).",
  modes: ["storybook", "storybook-ui-build", "storybook-ui-dev"],
});

// The files its cases share: the support code (the Storybook steps' placeholders by the addon's
// extension), the Storybook steps (each does nothing: the addon reads them), a button and its stories (a title of their own: Storybook's `stories` globs are the
// feature files'). The steps' `expect` is Storybook's (`storybook/test`, awaited: the preview has
// no Vitest), as a project's whose steps run in both.
export const support = `
import { storybook } from "@lotun/storybook-cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";
import type { StoryContext } from "@storybook/react-vite";

// Each scenario's World: its story, Storybook's own context.
export const { Given, When, Then, Before, After } = defineSupport((sb) =>
  sb.extend({ storybook }).world(({ extensions }) => ({
    story: extensions.storybook.story<StoryContext>(),
  })),
);
`;

export const storybookSteps = `
import { Given } from "../support/api.ts";

Given("the stories of {storybook:storiesFile}", () => {});
Given("the {storybook:story} story", () => {});
Given("the unmounted {storybook:storyUnmounted} story", () => {});
`;

export const steps = `
import { expect } from "storybook/test";
import { Then } from "../support/api.ts";

Then("the button says {string}", async ({ world }, label) => {
  await expect(world.story.canvasElement.textContent).toBe(label);
});
`;

export const button = `
import { createElement } from "react";

export const Button = ({ label }: { label: string }) =>
  createElement("button", null, label);
`;

export const buttonStories = `
import { createElement } from "react";
import { Button } from "./Button.ts";

export default {
  title: "Button",
  render: (args: { label: string }) => createElement(Button, args),
  args: { label: "Button" },
};

export const Primary = { args: { label: "Primary" } };
export const Secondary = { args: { label: "Secondary" } };
`;

/** The project's support code, Storybook steps, steps and button, and `files`. */
export const project = (files: Record<string, string>) => ({
  "features/support/api.ts": support,
  "features/steps/storybook.ts": storybookSteps,
  "features/steps/steps.ts": steps,
  "src/Button.ts": button,
  "src/Button.stories.ts": buttonStories,
  ...files,
});
