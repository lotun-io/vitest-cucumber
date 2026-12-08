import { testCase, withExpect } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "the root's steps and hooks share the World defineSupport's function makes (its type registered once)",
  files: {
    "features/support/world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export const support = defineSupport({ world: () => ({ items: [] as string[] }) });

declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
`,
    "features/steps/steps.ts": withExpect(`
import { expect } from "vitest";
import { Before, Given, Then } from "@lotun/vitest-cucumber";

Before((world) => {
  world.items.push("bag");
});
Given("I add an {word}", (world, item) => {
  world.items.push(item);
});
Then("I hold {string}", (world, items) => {
  expect(world.items.join(", ")).toBe(items);
});
`),
    "features/root.feature": `
Feature: Root

  Scenario: One
    Given I add an apple
    Then I hold "bag, apple"
`,
  },
  expect: [
    expect.vitest(expect.tests({ "Root > One": "passed" })),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-root--one": {
          status: "passed",
          steps: ["✓ Given I add an apple", '✓ Then I hold "bag, apple"'],
        },
      }),
    ),
  ],
});
