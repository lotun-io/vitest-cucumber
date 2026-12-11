import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { cucumberFirst } from "../configs.ts";
import { feature, log } from "./_meta.ts";

export default testCase({
  name: "cucumber imported in a setup file before the plugins' (through the alias, another plugin's setup file put first): its methods the plugin's already",
  config: cucumberFirst,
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
