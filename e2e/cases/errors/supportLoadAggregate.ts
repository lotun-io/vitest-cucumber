import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "a support file's AggregateError as it loads is its story's failure, its errors in the scenario's console group",
  modes: ["storybook-ui-build", "storybook-ui-dev"],
  files: {
    "features/steps/steps.ts": `
import { storybook } from "@lotun/storybook-cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport((sb) => sb.extend({ storybook }));

Given("the stories of {storybook:storiesFile}", () => {});
Given("the {storybook:story} story", () => {});
`,
    "features/steps/broken.ts": `
throw new AggregateError(
  [new Error("first"), new Error("second")],
  "two failed to load",
);
`,
    "features/errors.feature": `
Feature: Errors

  Background:
    Given the stories of "src/Empty.stories.ts"

  Scenario: Failing
    Given the "Basic" story
`,
  },
  expect: [
    expect.storybook.ui(
      expect.stories({
        "empty-feature-errors--failing": {
          status: "failed",
          steps: [],
          error: "two failed to load",
        },
      }),
      expect.storyConsole(
        "empty-feature-errors--failing",
        `
▼ Scenario: Failing
  AggregateError: two failed to load
    Caused by: 2 errors:
      Error: first
      Error: second
  Error: first
  Error: second
AggregateError: two failed to load
  Caused by: 2 errors:
    Error: first
    Error: second
`,
      ),
    ),
  ],
});
