import { meta } from "../../utils/cases.ts";

export default meta({
  description:
    "How feature files run as Vitest tests: unnamed and same-named scenarios, Vitest's bail, a feature\nwithout scenarios, one plugin serving several projects.",
  modes: ["node", "browser"],
});

// The file its cases share: a passing and a failing step.
export const steps = `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport();

Given("a passing step", () => {});
Given("a failing step", () => {
  throw new Error("the step failed");
});
`;
