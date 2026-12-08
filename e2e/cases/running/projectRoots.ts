import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { projectRoots } from "../configs.ts";

export default testCase({
  name: "one plugin in the root config serves projects of other roots, each its own root's support code",
  config: projectRoots,
  files: {
    "packages/a/features/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport();

Given("a step of a", () => {});
`,
    "packages/b/features/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given } = defineSupport();

Given("a step of b", () => {});
`,
    "packages/a/features/a.feature": `
Feature: A

  Scenario: In a
    Given a step of a

  Scenario: B's step
    Given a step of b
`,
    "packages/b/features/b.feature": `
Feature: B

  Scenario: In b
    Given a step of b
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "A > In a": "passed",
        "A > B's step": { state: "failed", error: "Undefined" },
        "B > In b": "passed",
      }),
    ),
  ],
});
