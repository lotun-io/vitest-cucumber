import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { compatibleNotIsolated } from "../configs.ts";
import { cucumberWorld } from "./_meta.ts";

const feature = (name: string) => `
Feature: ${name}

  Scenario: Named
    Given the world is named "${name}"
`;

export default testCase({
  name: "without isolate, cucumber's `world` is the running World in every feature file of the worker",
  config: compatibleNotIsolated,
  files: {
    "features/support/support.ts": cucumberWorld,
    "features/steps/world.ts": `
import { Given, world } from "@cucumber/cucumber";
import { expect } from "vitest";

Given("the world is named {string}", function (this: { name?: string }, name: string) {
  this.name = name;
  expect(world.name).toBe(name);
});
`,
    "features/a.feature": feature("A"),
    "features/b.feature": feature("B"),
  },
  expect: [
    expect.vitest(
      expect.tests({ "A > Named": "passed", "B > Named": "passed" }),
    ),
  ],
});
