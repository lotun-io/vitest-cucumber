import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { cucumberRequiredFirst } from "../configs.ts";
import { feature, log } from "./_meta.ts";

export default testCase({
  name: "cucumber required in a setup file before the plugins' (another plugin's setup file put first): its exports made the plugin's still",
  config: cucumberRequiredFirst,
  files: {
    "features/support/log.ts": log,
    "features/steps/cart.ts": `
import { Given, Then, When } from "@cucumber/cucumber";
import { log } from "../support/log.ts";

Given("an empty cart", () => {
  log("Given");
});
When("I add a red ball", () => {});
Then("the cart has 1 item", () => {});
`,
    "features/cart.feature": feature,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Cart > Adding": "passed" }),
      expect.written("log.txt", "Given\n"),
    ),
  ],
});
