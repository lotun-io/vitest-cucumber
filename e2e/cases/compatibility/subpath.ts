import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";

export default testCase({
  name: "`@cucumber/cucumber`'s subpaths stay cucumber's own (`@cucumber/cucumber/api`), only its entry the plugin's",
  config: compatible,
  files: {
    "features/steps/cart.ts": `
import { Given } from "@cucumber/cucumber";
import { loadConfiguration, runCucumber } from "@cucumber/cucumber/api";
import { expect } from "vitest";

Given("cucumber's API", () => {
  expect(loadConfiguration).toBeTypeOf("function");
  expect(runCucumber).toBeTypeOf("function");
});
`,
    "features/cart.feature": `
Feature: Cart

  Scenario: API
    Given cucumber's API
`,
  },
  expect: [expect.vitest(expect.tests({ "Cart > API": "passed" }))],
});
