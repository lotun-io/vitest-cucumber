import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";

export default testCase({
  name: "cucumber's setWorldConstructor and the plugin's defineSupport world: the World has two makers",
  config: compatible,
  files: {
    "features/support/api.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

export const { Given } = defineSupport({ world: () => ({ items: [] }) });
`,
    "features/support/world.ts": `
import { setWorldConstructor } from "@cucumber/cucumber";

setWorldConstructor(class Cart {});
`,
    "features/any.feature": `
Feature: Any

  Scenario: One
    Given anything
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Any > One": "skipped" }),
      expect.fileError(
        "features/any.feature",
        `[@lotun/vitest-cucumber] the World has two makers, keep one
  features/support/api.ts:3   # defineSupport's world
  features/support/world.ts:3 # setWorldConstructor`,
      ),
    ),
  ],
});
