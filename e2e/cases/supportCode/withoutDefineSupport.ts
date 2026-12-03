import { testCase } from "../../utils/cases.ts";
import { tests } from "../../utils/expect/index.ts";

export default testCase({
  name: "without defineSupport, the root's steps run on the runtime's own World",
  files: {
    "features/steps/steps.ts": `
import { expect } from "vitest";
import { Given } from "@lotun/vitest-cucumber";

Given("{int} apples", (world, count) => {
  expect(world).toBeTypeOf("object");
  expect(count).toBe(2);
});
`,
    "features/plain.feature": `
Feature: Plain

  Scenario: No support
    Given 2 apples
`,
  },
  expect: [tests({ "Plain > No support": "passed" })],
});
