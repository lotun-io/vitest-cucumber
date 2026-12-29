import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { logModule } from "../logModule.ts";

export default testCase({
  name: "a feature passes: its World, hooks, a step's arguments, an outline",
  files: {
    "features/support/log.ts": logModule,
    "features/steps/cart.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";
import { expect } from "vitest";
import { log } from "../support/log.ts";

const { Given, When, Then, Before, After, BeforeAll, AfterAll } = defineSupport((sb) =>
  sb.world(() => ({ items: [] as string[] })),
);

BeforeAll(() => {
  log("BeforeAll");
});
Before(({ world, scenario }) => {
  log(\`Before \${scenario.pickle.name}\`);
  world.items.push("bag");
});
After(({ world }) => {
  log(\`After \${world.items.join(",")}\`);
});
AfterAll(() => {
  log("AfterAll");
});

Given("a cart with:", ({ world, step }) => {
  world.items.push(...(step.dataTable?.raw().flat() ?? []));
});
When("I add {int} {string}", ({ world }, count, name) => {
  world.items.push(...Array.from({ length: count }, () => name));
});
Then("its note reads:", ({ world, step }) => {
  expect(step.docString?.content).toBe(world.items.join("\\n"));
});
`,
    "features/cart.feature": `
Feature: Cart

  Scenario Outline: Adding <name>
    Given a cart with:
      | apple |
    When I add <count> "<name>"
    Then its note reads:
      """
      bag
      apple
      <items>
      """

    Examples:
      | name | count | items      |
      | pear | 1     | pear       |
      | plum | 2     | plum\\nplum |
`,
  },
  expect: [
    expect.vitest(
      expect.tests({
        "Cart > Adding <name> > Adding pear": "passed",
        "Cart > Adding <name> > Adding plum": "passed",
      }),
      expect.written(
        "log.txt",
        `
BeforeAll
Before Adding pear
After bag,apple,pear
Before Adding plum
After bag,apple,plum,plum
AfterAll
`,
      ),
    ),
  ],
});
