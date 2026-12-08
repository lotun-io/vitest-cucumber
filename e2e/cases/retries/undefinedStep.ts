import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { retried } from "../configs.ts";
import { logModule, steps, support } from "./_meta.ts";

export default testCase({
  name: "a scenario with an undefined step is retried as Vitest retries any failed test: run again every attempt",
  config: retried,
  files: {
    "features/support/api.ts": support,
    "features/steps/attempts.ts": steps,
    "features/support/log.ts": logModule,
    "features/cart.feature": `
Feature: Cart

  Scenario: Undefined
    Given "undefined" passes on attempt 1
    When I do something nobody defined
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Cart > Undefined": { state: "failed", error: "Undefined steps:" },
      }),
      expect.written(
        "log.txt",
        `
undefined 1
undefined 2
undefined 3
`,
      ),
    ),
  ],
});
