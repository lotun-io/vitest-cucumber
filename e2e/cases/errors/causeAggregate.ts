import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "a cause that's an AggregateError stays the cause, listing its members (its code when it has no message), which follow as failures",
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport();

Given("a fetch that's refused", () => {
  const refused = new AggregateError(
    [
      new Error("connect ECONNREFUSED ::1:59321"),
      new Error("connect ECONNREFUSED 127.0.0.1:59321"),
    ],
    "",
  );
  Object.assign(refused, { code: "ECONNREFUSED" });
  throw new TypeError("fetch failed", { cause: refused });
});
`,
    "features/cause.feature": `
Feature: Cause

  Scenario: Refused
    Given a fetch that's refused
`,
  },
  expect: [
    expect.vitest(
      expect.testErrors("Cause > Refused", [
        "fetch failed",
        "connect ECONNREFUSED ::1:59321",
        "connect ECONNREFUSED 127.0.0.1:59321",
      ]),
      expect.output("Caused by: AggregateError: [ECONNREFUSED]\n"),
      expect.output(
        "Caused by: 2 errors: \n  Error: connect ECONNREFUSED ::1:59321\n  Error: connect ECONNREFUSED 127.0.0.1:59321\n",
      ),
      expect.outputWithout("Serialized Error: { errors"),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-cause--refused": {
          status: "failed",
          steps: ["✗ Given a fetch that's refused"],
          error: "fetch failed",
        },
      }),
      expect.storyConsole(
        "empty-feature-cause--refused",
        `
▼ Scenario: Refused
  TypeError: fetch failed
    Caused by: AggregateError: [ECONNREFUSED]
    Caused by: 2 errors:
      Error: connect ECONNREFUSED ::1:59321
      Error: connect ECONNREFUSED 127.0.0.1:59321
  Error: connect ECONNREFUSED ::1:59321
  Error: connect ECONNREFUSED 127.0.0.1:59321
TypeError: fetch failed
  Caused by: AggregateError: [ECONNREFUSED]
  Caused by: 2 errors:
    Error: connect ECONNREFUSED ::1:59321
    Error: connect ECONNREFUSED 127.0.0.1:59321
`,
      ),
    ),
  ],
});
