import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { fakeTimersNotIsolated } from "../configs.ts";

const feature = (name: string) => `
Feature: ${name}

  Scenario: Fake
    Then the timers are fake
`;

export default testCase({
  name: "without isolate, the setup files run again before each feature file: the last file's fake timers are no error",
  config: fakeTimersNotIsolated,
  files: {
    "features/steps/timers.ts": `
import { Then } from "@lotun/vitest-cucumber";
import { expect, vi } from "vitest";

Then("the timers are fake", () => {
  expect(vi.isFakeTimers()).toBe(true);
});
`,
    "features/a.feature": feature("A"),
    "features/b.feature": feature("B"),
  },
  expect: [
    expect.vitest(expect.tests({ "A > Fake": "passed", "B > Fake": "passed" })),
  ],
});
