import { type Config, meta, testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default meta({
  modes: ["node"],
  description:
    "Each of Vitest's pools (`forks`, `threads`, `vmForks`, `vmThreads`) runs a project's features the same: the\nplugin's steps and World, cucumber's code (`defineSupport`'s `compatibility`: its `world` and `context`,\nits `DataTable`), a cucumber step's own timeout under a setup file's fake timers, the steps keeping the\nfakes; two feature files.",
});

/** The case, run on `config`'s pool. */
export const pooledCase = (config: Config) =>
  testCase({
    name: `a project's features run in ${config.name}`,
    config,
    files: {
      "features/support/api.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given, Then } = defineSupport({
  compatibility: ["@cucumber/cucumber"],
  context: ({ parameters }) => ({ parameters }),
  world: () => ({ items: [] as string[] }),
});
`,
      "features/steps/plugin.ts": `
import { expect, vi } from "vitest";
import { Given, Then } from "../support/api.ts";

Given("an empty cart", (world) => {
  world.items = [];
});
Then("the timers are fake", () => {
  expect(vi.isFakeTimers()).toBe(true);
});
`,
      "features/steps/cucumber.ts": `
import { BeforeAll, DataTable, Given, Then, When, context, world } from "@cucumber/cucumber";
import { expect } from "vitest";

BeforeAll(() => {
  expect(context.parameters).toEqual({});
});
When("I add a {word}", (item: string) => {
  world.items.push(item);
});
Then("the cart holds:", (table: DataTable) => {
  expect(table).toBeInstanceOf(DataTable);
  expect(world.items).toEqual(table.raw().flat());
});
Given("a step that never ends", { timeout: 200 }, () => new Promise(() => {}));
`,
      "features/cart.feature": `
Feature: Cart

  Scenario: Adding
    Given an empty cart
    When I add a ball
    And I add a cube
    Then the cart holds:
      | ball |
      | cube |
    And the timers are fake
`,
      "features/timeout.feature": `
Feature: Timeout

  Scenario: Never ending
    Given a step that never ends
`,
    },
    expect: [
      expect.vitest(
        expect.tests({
          "Cart > Adding": "passed",
          "Timeout > Never ending": {
            state: "failed",
            error:
              "function timed out, ensure the promise resolves within 200 milliseconds",
          },
        }),
      ),
    ],
  });
