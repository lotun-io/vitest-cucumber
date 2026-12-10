import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { twoWorkers } from "../configs.ts";
import { compatible } from "./_meta.ts";

const feature = (name: string) => `
Feature: ${name}

  Scenario: Reading
    Given the worker's environment
`;

export default testCase({
  name: "with two workers, each worker's CUCUMBER_WORKER_ID is 0 or 1, CUCUMBER_TOTAL_WORKERS 2",
  config: twoWorkers,
  files: {
    "features/support/compatible.ts": compatible,
    "features/steps/env.ts": `
import { Given } from "@cucumber/cucumber";
import { expect } from "vitest";

Given("the worker's environment", () => {
  expect(["0", "1"]).toContain(process.env.CUCUMBER_WORKER_ID);
  expect(process.env.CUCUMBER_TOTAL_WORKERS).toBe("2");
});
`,
    "features/a.feature": feature("A"),
    "features/b.feature": feature("B"),
    "features/c.feature": feature("C"),
  },
  expect: [
    expect.vitest(
      expect.tests({
        "A > Reading": "passed",
        "B > Reading": "passed",
        "C > Reading": "passed",
      }),
    ),
  ],
});
