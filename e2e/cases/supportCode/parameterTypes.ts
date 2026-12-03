import { testCase } from "../../utils/cases.ts";
import { tests } from "../../utils/expect/index.ts";
import { api } from "./_meta.ts";

export default testCase({
  name: "a parameter type's transformer gets the World first",
  files: {
    "features/support/api.ts": api(`{
  world: () => ({ shop: "fruit" }),
  parameterTypes: {
    color: {
      regexp: /red|green/,
      transformer: (world, name) => \`\${world.shop}:\${name}\`,
    },
  },
}`),
    "features/steps/steps.ts": `
import { expect } from "vitest";
import { Given } from "../support/api.ts";

Given("a {color} apple", (_world, color) => {
  expect(color).toBe("fruit:red");
});
`,
    "features/types.feature": `
Feature: Types

  Scenario: A color
    Given a red apple
`,
  },
  expect: [tests({ "Types > A color": "passed" })],
});
