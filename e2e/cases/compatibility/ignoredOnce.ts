import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatibleNotIsolated } from "../configs.ts";

export default testCase({
  name: "an ignored settings call is warned of once per worker: a second call, a second feature file in the worker, none",
  config: compatibleNotIsolated,
  files: {
    "features/steps/cart.ts": `
import { Given, setDefaultTimeout } from "@cucumber/cucumber";

setDefaultTimeout(1000);
setDefaultTimeout(2000);

Given("a cart", function () {});
`,
    "features/a.feature": `
Feature: A

  Scenario: One
    Given a cart
`,
    "features/b.feature": `
Feature: B

  Scenario: One
    Given a cart
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "A > One": "passed", "B > One": "passed" }),
      expect.output(
        /^(?![\s\S]*setDefaultTimeout is ignored[\s\S]*setDefaultTimeout is ignored)[\s\S]*\[@lotun\/vitest-cucumber\] setDefaultTimeout is ignored, set defineSupport's \.timeouts\(\), or Vitest's testTimeout and hookTimeout, instead\n/,
      ),
    ),
  ],
});
