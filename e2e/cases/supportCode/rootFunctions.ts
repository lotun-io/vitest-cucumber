import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule } from "../expectModule.ts";

export default testCase({
  name: "the root's steps and hooks share the World defineSupport's .world() makes (its type registered once)",
  files: {
    "features/support/support.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export const support = defineSupport((sb) => sb.world(() => ({ items: [] as string[] })));

declare module "@lotun/vitest-cucumber" {
  interface Register {
    support: typeof support;
  }
}
`,
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": `
import { expect } from "../support/expect.ts";
import { Before, Given, Then } from "@lotun/vitest-cucumber";

Before(({ world }) => {
  world.items.push("bag");
});
Given("I add an {word}", ({ world }, item) => {
  world.items.push(item);
});
Then("I hold {string}", ({ world }, items) => {
  expect(world.items.join(", ")).toBe(items);
});
`,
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
