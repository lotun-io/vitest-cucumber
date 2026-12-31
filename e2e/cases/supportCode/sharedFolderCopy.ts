import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { sharedFolder } from "../configs.ts";
import { api } from "./_meta.ts";

export default testCase({
  name: "a shared folder with a copy of the plugin of its own (a monorepo's package): in a page its steps run with the project's copy, its own never loaded",
  // In node mode each copy is used.
  modes: ["browser", "storybook", "storybook-ui-build", "storybook-ui-dev"],
  config: sharedFolder,
  files: {
    // The folder's own copy: a page that loads it fails.
    "shared/node_modules/@lotun/vitest-cucumber/package.json": `{
  "name": "@lotun/vitest-cucumber",
  "type": "module",
  "exports": "./index.js"
}
`,
    "shared/node_modules/@lotun/vitest-cucumber/index.js": `
export const Given = () => {
  throw new Error("the shared folder's own copy of the plugin");
};
`,
    "shared/steps.ts": `
import { Given } from "@lotun/vitest-cucumber";

Given("a shared step", () => {});
`,
    "features/support/api.ts": api(),
    "features/steps.ts": `
import { Then } from "./support/api.ts";

Then("a step of the project", () => {});
`,
    "features/cart.feature": `
Feature: Cart

  Scenario: Both folders' steps
    Given a shared step
    Then a step of the project
`,
  },
  expect: [
    expect.vitest(expect.tests({ "Cart > Both folders' steps": "passed" })),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-cart--both-folders-steps": {
          status: "passed",
          steps: ["✓ Given a shared step", "✓ Then a step of the project"],
        },
      }),
    ),
  ],
});
