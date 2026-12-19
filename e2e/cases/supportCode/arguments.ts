import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule } from "../expectModule.ts";
import { api } from "./_meta.ts";

export default testCase({
  name: "a step gets the World, then its expression's arguments as their types, a regular expression's groups by the parameter types they match",
  files: {
    "features/support/api.ts": api(`({ world: () => ({ cart: "mine" }) })`),
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": `
import { expect } from "../support/expect.ts";
import { Given } from "../support/api.ts";

Given("{int} {float} {string} {word}", (world, int, float, string, word) => {
  expect(world).toEqual({ cart: "mine" });
  expect([int, float, string, word]).toEqual([3, 1.5, "a b", "c"]);
});
Given(/^(\\d+) apples? and (\\w+)$/, (_world, count, fruit) => {
  expect([count, fruit]).toEqual([2, "pears"]);
});
`,
    "features/arguments.feature": `
Feature: Arguments

  Scenario: An expression
    Given 3 1.5 "a b" c

  Scenario: A regular expression
    Given 2 apples and pears
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Arguments > An expression": "passed",
        "Arguments > A regular expression": "passed",
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-arguments--an-expression": {
          status: "passed",
          steps: ['✓ Given 3 1.5 "a b" c'],
        },
        "empty-feature-arguments--a-regular-expression": {
          status: "passed",
          steps: ["✓ Given 2 apples and pears"],
        },
      }),
    ),
  ],
});
