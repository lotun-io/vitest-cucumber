import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule } from "../expectModule.ts";

export default testCase({
  name: "without defineSupport, the root's steps run without a World (undefined)",
  files: {
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": `
import { expect } from "../support/expect.ts";
import { Given } from "@lotun/vitest-cucumber";

Given("{int} apples", ({ world }, count) => {
  expect(world).toBeUndefined();
  expect(count).toBe(2);
});
`,
    "features/plain.feature": `
Feature: Plain

  Scenario: No support
    Given 2 apples
`,
  },
  expect: [
    expect.vitest(expect.tests({ "Plain > No support": "passed" })),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-plain--no-support": {
          status: "passed",
          steps: ["✓ Given 2 apples"],
        },
      }),
    ),
  ],
});
