import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "without compatibility, none of cucumber's parallel workers' environment variables is set",
  files: {
    "features/steps/env.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { expect } from "vitest";

const { Given } = defineSupport();

Given("the worker's environment", () => {
  expect(process.env.CUCUMBER_PARALLEL).toBeUndefined();
  expect(process.env.CUCUMBER_WORKER_ID).toBeUndefined();
  expect(process.env.CUCUMBER_TOTAL_WORKERS).toBeUndefined();
});
`,
    "features/a.feature": `
Feature: A

  Scenario: Reading
    Given the worker's environment
`,
  },
  expect: [expect.vitest(expect.tests({ "A > Reading": "passed" }))],
});
