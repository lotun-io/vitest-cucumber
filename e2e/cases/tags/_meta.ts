import { meta, withExpect } from "../../utils/cases.ts";

export default meta({
  description:
    "A scenario's Gherkin tags are its test's Vitest tags: combined from its feature's, rule's, own and\nexamples', `@tag(<name>)` adding a tag as written, `@tag(!<name>)` taking one away; a hook's tags a\nVitest tag expression.",
  modes: ["node", "browser", "storybook", "storybook-build", "storybook-dev"],
});

// The files its cases share: a World logging the hooks that ran, and steps checking it.
export const support = `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given, Then, Before } = defineSupport({
  world: () => ({ hooks: [] as string[] }),
});
`;

export const steps = withExpect(`
import { expect } from "vitest";
import { Then } from "../support/api.ts";

Then("a step passes", () => {});
Then("the hooks were: {string}", (world, hooks) => {
  expect(world.hooks.join(", ")).toBe(hooks);
});
`);

/** The project's support code and steps, and `files`. */
export const project = (files: Record<string, string>) => ({
  "features/support/api.ts": support,
  "features/steps/steps.ts": steps,
  ...files,
});
