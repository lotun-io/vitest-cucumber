import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule } from "../expectModule.ts";
import { api } from "./_meta.ts";

export default testCase({
  name: "a step's `step` has its dataTable and docString, each undefined when it has none, the expression's arguments after it; a doc string's text and media type",
  files: {
    "features/support/api.ts": api(),
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": `
import { expect } from "../support/expect.ts";
import { Given } from "../support/api.ts";

Given("{int} items:", ({ step }, count) => {
  expect(count).toBe(2);
  expect(step.dataTable?.hashes()).toEqual([{ name: "apple" }, { name: "pear" }]);
  expect(step.docString).toBeUndefined();
});
Given("a note:", ({ step }) => {
  expect(step.dataTable).toBeUndefined();
  expect(step.docString?.content).toBe("Deliver\\nby noon");
  expect(step.docString?.mediaType).toBeUndefined();
});
Given("the lines:", ({ step }) => {
  expect(step.docString?.mediaType).toBe("json");
  expect(JSON.parse(step.docString?.content ?? "")).toEqual([{ name: "apple" }]);
});
Given("nothing more", ({ step: { pickle, ...data } }) => {
  expect(pickle.text).toBe("nothing more");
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

  Scenario: A media type
    Given the lines:
      """json
      [{ "name": "apple" }]
      """

  Scenario: Neither
    Given nothing more
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Data > A table": "passed",
        "Data > A doc string": "passed",
        "Data > A media type": "passed",
        "Data > Neither": "passed",
      }),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-data--a-table": {
          status: "passed",
          steps: ["✓ Given 2 items:"],
        },
        "empty-feature-data--a-doc-string": {
          status: "passed",
          steps: ["✓ Given a note:"],
        },
        "empty-feature-data--a-media-type": {
          status: "passed",
          steps: ["✓ Given the lines:"],
        },
        "empty-feature-data--neither": {
          status: "passed",
          steps: ["✓ Given nothing more"],
        },
      }),
    ),
  ],
});
