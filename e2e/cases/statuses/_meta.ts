import { meta, withExpect } from "../../utils/cases.ts";

export default meta({
  description:
    "A scenario's outcome is its Vitest test's state: an undefined or pending step fails it (cucumber's\nstrict), a skipped step skips it.",
  modes: ["node", "browser", "storybook", "storybook-build", "storybook-dev"],
});

// The files its cases share: a cart's World and its steps.
export const support = `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given, When, Then } = defineSupport({ world: () => ({ total: 0 }) });
`;

export const steps = withExpect(`
import { expect } from "vitest";
import { Given, Then, When } from "../support/api.ts";

Given("an empty cart", (world) => {
  world.total = 0;
});
When("I add {int} items", (world, count) => {
  world.total += count;
});
Then("the cart holds {int} items", (world, total) => {
  expect(world.total).toBe(total);
});
Then("it isn't done yet", () => "pending");
Then("it's skipped", () => "skipped");
`);
