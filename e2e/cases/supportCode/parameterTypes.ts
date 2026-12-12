import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { expectModule } from "../expectModule.ts";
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
    "features/support/expect.ts": expectModule,
    "features/steps/steps.ts": `
import { expect } from "../support/expect.ts";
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
  expect: [
    expect.vitest(expect.tests({ "Types > A color": "passed" })),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-types--a-color": {
          status: "passed",
          steps: ["✓ Given a red apple"],
        },
      }),
    ),
  ],
});
