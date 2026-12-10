import { testCase, withExpect } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";

export default testCase({
  name: "without defineSupport, the root's steps run without a World (undefined)",
  files: {
    "features/steps/steps.ts": withExpect(`
import { expect } from "vitest";
import { Given } from "@lotun/vitest-cucumber";

Given("{int} apples", (world, count) => {
  expect(world).toBeUndefined();
  expect(count).toBe(2);
});
`),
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
