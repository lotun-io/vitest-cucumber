import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { twoInstances } from "../configs.ts";

export default testCase({
  name: "each instance of a browser runs every feature file: its BeforeAll hooks, a World per scenario",
  config: twoInstances,
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given, Before, BeforeAll } = defineSupport((sb) => sb.world(() => ({ greeting: "" })));

let ready = false;
BeforeAll(() => {
  ready = true;
});
Before(({ world }) => {
  world.greeting = "hello";
});
Given("a step", ({ world }) => {
  if (!ready || world.greeting !== "hello") {
    throw new Error(\`ready: \${String(ready)}, greeting: \${world.greeting}\`);
  }
});
`,
    "features/a.feature": `
Feature: A

  Scenario: Passing
    Given a step
`,
    "features/b.feature": `
Feature: B

  Scenario: Passing
    Given a step
`,
  },
  expect: [
    expect.vitest(
      expect.tests({ "A > Passing": "passed", "B > Passing": "passed" }),
      // An instance's name as Vitest prints it: a badge with colors, `|one|` without them.
      expect.output(/✓ +\|?one\|? +features\/a\.feature/),
      expect.output(/✓ +\|?two\|? +features\/a\.feature/),
      expect.output(/✓ +\|?one\|? +features\/b\.feature/),
      expect.output(/✓ +\|?two\|? +features\/b\.feature/),
    ),
  ],
});
