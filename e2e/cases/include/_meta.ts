import { meta } from "../../utils/cases.ts";

export default meta({
  description:
    "The project's `include` is which feature files run (`.feature`, Gherkin in Markdown `.feature.md`),\nnext to Vitest's own test files; a feature file's path is its own, whatever its characters.",
  modes: ["node", "browser"],
});

// The files its cases share: a passing and a failing step, a feature in `features/`, one in `specs/`.
export const steps = `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport();

Given("a passing step", () => {});
Given("a failing step", () => {
  throw new Error("the step failed");
});
`;

export const features = {
  "features/steps/steps.ts": steps,
  "features/a.feature": `
Feature: A

  Scenario: In features
    Given a passing step
`,
  "specs/b.feature": `
Feature: B

  Scenario: In specs
    Given a passing step
`,
};
