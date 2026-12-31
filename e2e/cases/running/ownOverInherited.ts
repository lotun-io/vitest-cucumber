import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { ownOverInherited } from "../configs.ts";

export default testCase({
  name: "a project's own plugin runs it, not the one it inherits from the root config",
  config: ownOverInherited,
  files: {
    "features/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport();

Given("a step of the project's own support code", () => {});
`,
    "features/own.feature": `
Feature: Own

  Scenario: Its support code
    Given a step of the project's own support code
`,
  },
  expect: [expect.vitest(expect.tests({ "Own > Its support code": "passed" }))],
});
