import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";
import { cucumberWorld } from "./_meta.ts";

export default testCase({
  name: "cucumber's steps in a support file loading before the one defining the World: recorded as cucumber's, its World and DataTable at run time",
  config: compatible,
  files: {
    "features/support/a-steps.ts": `
import { DataTable, Given, type World } from "@cucumber/cucumber";
import { expect } from "vitest";

Given("the items:", function (this: World, table: DataTable) {
  expect(table).toBeInstanceOf(DataTable);
  expect(table.raw()).toEqual([["ball"]]);
  expect(this.parameters).toEqual({});
});
`,
    "features/support/support.ts": cucumberWorld,
    "features/cart.feature": `
Feature: Cart

  Scenario: Items
    Given the items:
      | ball |
`,
  },
  expect: [expect.vitest(expect.tests({ "Cart > Items": "passed" }))],
});
