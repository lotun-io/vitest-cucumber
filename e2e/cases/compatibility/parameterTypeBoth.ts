import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatible } from "../configs.ts";

export default testCase({
  name: "a parameter type defineSupport().extend and cucumber both define: the plugin's, cucumber's steps too, cucumber's warned of in the feature file's output",
  config: compatible,
  files: {
    "features/support/world.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

defineSupport()
  .world(() => ({ shop: "the shop" }))
  .extend({
    parameterTypes: {
      color: { regexp: /red|blue/, transformer: (world, color) => \`\${world.shop}'s \${color}\` },
    },
  });
`,
    "features/steps/cart.ts": `
import { defineParameterType, Given } from "@cucumber/cucumber";

defineParameterType({ name: "color", regexp: /red|blue/, transformer: (color: string) => \`cucumber's \${color}\` });

Given("a {color} ball", function (color: string) {
  if (color !== "the shop's red") {
    throw new Error(\`the color is \${color}\`);
  }
});
`,
    "features/cart.feature": `
Feature: Cart

  Scenario: Color
    Given a red ball
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "Cart > Color": "passed" }),
      expect.output(
        `stderr | features/cart.feature
[@lotun/vitest-cucumber] defineParameterType "color" is defined by defineSupport().extend too: that one is used
`,
      ),
    ),
  ],
});
