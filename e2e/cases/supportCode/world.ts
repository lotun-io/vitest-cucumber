import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule } from "../expectModule.ts";
import { api } from "./_meta.ts";

export default testCase({
  name: "defineSupport's .world() makes each scenario's World, its promise awaited, given the run's context",
  files: {
    "features/support/api.ts": api(`
    .context(({ parameters }) => ({ parameters }))
    .world(async ({ context }) => {
      await Promise.resolve();
      return { items: [] as string[], context };
    })`),
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": `
import { expect } from "../support/expect.ts";
import { Given, Then } from "../support/api.ts";

Given("I add an {word}", ({ world }, item) => {
  world.items.push(item);
});
Then("the cart holds {string}", ({ world }, items) => {
  expect(world.items.join(", ")).toBe(items);
  expect(world.context).toEqual({ parameters: {} });
});
`,
    "features/world.feature": `
Feature: World

  Scenario: One
    Given I add an apple
    Then the cart holds "apple"

  Scenario: Another, with a World of its own
    Given I add an orange
    Then the cart holds "orange"
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "World > One": "passed",
        "World > Another, with a World of its own": "passed",
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-world--one": {
          status: "passed",
          steps: ["✓ Given I add an apple", '✓ Then the cart holds "apple"'],
        },
        "empty-feature-world--another-with-a-world-of-its-own": {
          status: "passed",
          steps: ["✓ Given I add an orange", '✓ Then the cart holds "orange"'],
        },
      }),
    ),
  ],
});
