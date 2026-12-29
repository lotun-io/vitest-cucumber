import { meta } from "../../utils/cases.ts";
import { expectModule } from "../expectModule.ts";

export { expectModule };

export default meta({
  description:
    "A scenario's outcome is its Vitest test's state: an undefined or pending step fails it (cucumber's\nstrict), a skipped step skips it.",
  modes: [
    "node",
    "browser",
    "storybook",
    "storybook-ui-build",
    "storybook-ui-dev",
  ],
});

// The files its cases share: a cart's World and its steps.
export const support = `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given, When, Then } = defineSupport((sb) => sb.world(() => ({ total: 0 })));
`;

export const steps = `
import { expect } from "../support/expect.ts";
import { Given, Then, When } from "../support/api.ts";

Given("an empty cart", ({ world }) => {
  world.total = 0;
});
When("I add {int} items", ({ world }, count) => {
  world.total += count;
});
Then("the cart holds {int} items", ({ world }, total) => {
  expect(world.total).toBe(total);
});
Then("it isn't done yet", ({ scenario }) => scenario.pending("next week"));
Then("it's skipped", ({ scenario }) => scenario.skip("not sold here"));
`;
