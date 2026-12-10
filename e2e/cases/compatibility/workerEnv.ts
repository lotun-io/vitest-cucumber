import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { notIsolated } from "../configs.ts";
import { compatible, log } from "./_meta.ts";

const feature = (name: string) => `
Feature: ${name}

  Scenario: Reading
    Given the worker's environment
`;

export default testCase({
  name: "cucumber's parallel workers' environment: CUCUMBER_PARALLEL, CUCUMBER_WORKER_ID from 0, CUCUMBER_TOTAL_WORKERS Vitest's maxWorkers, as the support code loads",
  config: notIsolated,
  files: {
    "features/support/compatible.ts": compatible,
    "features/support/log.ts": log,
    "features/steps/env.ts": `
import { Given } from "@cucumber/cucumber";
import { log } from "../support/log.ts";

const { CUCUMBER_PARALLEL, CUCUMBER_WORKER_ID, CUCUMBER_TOTAL_WORKERS } = process.env;
log(\`loaded: \${String(CUCUMBER_PARALLEL)} \${String(CUCUMBER_WORKER_ID)} \${String(CUCUMBER_TOTAL_WORKERS)}\`);

Given("the worker's environment", () => {
  log(\`step: \${String(process.env.CUCUMBER_WORKER_ID)}\`);
});
`,
    "features/a.feature": feature("A"),
    "features/b.feature": feature("B"),
  },
  expect: [
    expect.vitest(
      expect.tests({ "A > Reading": "passed", "B > Reading": "passed" }),
      expect.written(
        "log.txt",
        `
loaded: true 0 1
step: 0
step: 0
`,
      ),
    ),
  ],
});
