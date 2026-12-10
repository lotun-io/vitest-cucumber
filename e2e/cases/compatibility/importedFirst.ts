import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { cucumberFirst } from "../configs.ts";
import { compatible, feature, log } from "./_meta.ts";

export default testCase({
  name: "cucumber imported before the plugin's setup file (another plugin's setup file put first): the plugin's error",
  config: cucumberFirst,
  files: {
    "features/support/compatible.ts": compatible,
    "features/support/log.ts": log,
    "features/steps/cart.ts": `
import { Given } from "@cucumber/cucumber";

Given("an empty cart", () => {});
`,
    "features/cart.feature": feature,
  },
  expect: [
    expect.vitest(
      expect.fileError(
        "features/cart.feature",
        "[@lotun/vitest-cucumber] @cucumber/cucumber imported before the plugin's setup file: its `world` and `context` can't be the running ones",
      ),
    ),
  ],
});
