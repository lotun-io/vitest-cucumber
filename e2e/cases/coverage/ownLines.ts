import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { coverageReport } from "../configs.ts";

export default testCase({
  name: "the support code and the modules it imports are covered at their own lines",
  config: coverageReport,
  files: {
    "src/calculator.ts": `
// Its type: Node would strip it in place, Vite's transform removes it (other positions).
export type Operator = "+" | "-" | "*";

export function calculate(left: number, operator: Operator, right: number): number {
  switch (operator) {
    case "+":
      return left + right;
    case "-":
      return left - right;
    default:
      return left * right;
  }
}

export function neverCalled(value: number): string {
  return \`never: \${value}\`;
}
`,
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { calculate, type Operator } from "../../src/calculator.ts";

const { Given, Then } = defineSupport((sb) => sb.world(() => ({ result: 0 })));

Given("I calculate {int} {word} {int}", ({ world }, left, operator, right) => {
  world.result = calculate(left, operator as Operator, right);
});

Then("the result is {int}", ({ world }, expected) => {
  expect(world.result).toBe(expected);
});

Then("an unused step", () => {
  throw new Error("never runs");
});
`,
    "features/calculator.feature": `
Feature: Calculator

  Scenario: Adding
    Given I calculate 1 + 2
    Then the result is 3

  Scenario: Multiplying
    Given I calculate 2 * 3
    Then the result is 6
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Calculator > Adding": "passed",
        "Calculator > Multiplying": "passed",
      }),
      expect.coverage("src/calculator.ts", { 5: 2, 7: 1, 9: 0, 11: 1, 16: 0 }),
      expect.coverage("features/steps/steps.ts", {
        5: 2,
        7: 1,
        8: 2,
        11: 1,
        12: 2,
        15: 1,
        16: 0,
      }),
    ),
  ],
});
