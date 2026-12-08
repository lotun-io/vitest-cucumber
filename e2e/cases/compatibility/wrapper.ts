import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";
import { log } from "./_meta.ts";

export default testCase({
  name: "cucumber's definition function wrapper wraps cucumber's definitions, not the plugin's own",
  config: compatible,
  files: {
    "features/support/log.ts": log,
    "features/support/wrapper.ts": `
import { setDefinitionFunctionWrapper } from "@cucumber/cucumber";
import { log } from "./log.ts";

setDefinitionFunctionWrapper(
  (code: (...args: unknown[]) => unknown) =>
    function (this: unknown, ...args: unknown[]) {
      log("wrapped");
      return code.apply(this, args);
    },
);
`,
    "features/steps/cart.ts": `
import * as cucumber from "@cucumber/cucumber";
import { Given } from "@lotun/vitest-cucumber";
import { log } from "../support/log.ts";

cucumber.Given("a cucumber step", function () {
  log("cucumber step");
});
Given("a plugin step", () => {
  log("plugin step");
});
`,
    "features/cart.feature": `
Feature: Cart

  Scenario: Wrapped
    Given a cucumber step
    And a plugin step
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Cart > Wrapped": "passed" }),
      expect.written(
        "log.txt",
        `
wrapped
cucumber step
plugin step
`,
      ),
    ),
  ],
});
