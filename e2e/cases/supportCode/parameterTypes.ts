import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule } from "../expectModule.ts";
import { api } from "./_meta.ts";

export default testCase({
  name: "parameter types: a transformer gets the World first; without one, the match itself; several regular expressions; the one a regular expression's group prefers",
  files: {
    "features/support/api.ts": api(`
  .world(() => ({ shop: "fruit" }))
  .extend({
    parameterTypes: {
      color: {
        regexp: /red|green/,
        transformer: (world, name) => \`\${world.shop}:\${name}\`,
      },
      // No transformer: the match itself.
      size: { regexp: /small|large/ },
      // Several regular expressions: any of them matches.
      fruit: {
        regexp: [/apples?/, /pears?/],
        transformer: (_world, name) => name.replace(/s$/, ""),
      },
      // Two types of one regular expression: a regular expression step's group is the preferred one's.
      currency: {
        regexp: /[A-Z]{3}/,
        transformer: (_world, code) => ({ currency: code }),
        preferForRegexpMatch: true,
      },
      airport: {
        regexp: /[A-Z]{3}/,
        transformer: (_world, code) => ({ airport: code }),
      },
    },
  })`),
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": `
import { expect } from "../support/expect.ts";
import { Given } from "../support/api.ts";

Given("a {color} apple", (_world, color) => {
  expect(color).toBe("fruit:red");
});
Given("{int} {size} {fruit}", (_world, count, size, fruit) => {
  expect([count, size, fruit]).toEqual([2, "large", "pear"]);
});
Given(/^I pay in ([A-Z]{3})$/, (_world, paid) => {
  expect(paid).toEqual({ currency: "EUR" });
});
Given("I fly to {airport}", (_world, airport) => {
  expect(airport).toEqual({ airport: "VIE" });
});
`,
    "features/types.feature": `
Feature: Types

  Scenario: A color
    Given a red apple

  Scenario: A size and a fruit
    Given 2 large pears

  Scenario: Preferred
    Given I pay in EUR
    And I fly to VIE
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Types > A color": "passed",
        "Types > A size and a fruit": "passed",
        "Types > Preferred": "passed",
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-types--a-color": {
          status: "passed",
          steps: ["✓ Given a red apple"],
        },
        "empty-feature-types--a-size-and-a-fruit": {
          status: "passed",
          steps: ["✓ Given 2 large pears"],
        },
        "empty-feature-types--preferred": {
          status: "passed",
          steps: ["✓ Given I pay in EUR", "✓ And I fly to VIE"],
        },
      }),
    ),
  ],
});
