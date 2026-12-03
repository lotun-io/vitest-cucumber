import { testCase } from "../../utils/cases.ts";
import { tests } from "../../utils/expect/index.ts";
import { api } from "./_meta.ts";

export default testCase({
  name: "a step's last argument is its { dataTable, docString }, each undefined when it has none",
  files: {
    "features/support/api.ts": api(),
    "features/steps/steps.ts": `
import { expect } from "vitest";
import { Given } from "../support/api.ts";

Given("{int} items:", (_world, count, { dataTable, docString }) => {
  expect(count).toBe(2);
  expect(dataTable?.hashes()).toEqual([{ name: "apple" }, { name: "pear" }]);
  expect(docString).toBeUndefined();
});
Given("a note:", (_world, { dataTable, docString }) => {
  expect(dataTable).toBeUndefined();
  expect(docString).toBe("Deliver\\nby noon");
});
Given("nothing more", (_world, data) => {
  expect(data).toEqual({ dataTable: undefined, docString: undefined });
});
`,
    "features/data.feature": `
Feature: Data

  Scenario: A table
    Given 2 items:
      | name  |
      | apple |
      | pear  |

  Scenario: A doc string
    Given a note:
      """
      Deliver
      by noon
      """

  Scenario: Neither
    Given nothing more
`,
  },
  expect: [
    tests({
      "Data > A table": "passed",
      "Data > A doc string": "passed",
      "Data > Neither": "passed",
    }),
  ],
});
