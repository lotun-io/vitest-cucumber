import { testCase } from "../../utils/cases.ts";
import { output, tests } from "../../utils/expect/index.ts";
import { twoInstances } from "../configs.ts";

export default testCase({
  name: "each instance of a browser runs every feature file: its BeforeAll hooks, a World per scenario",
  config: twoInstances,
  files: {
    "features/steps/steps.ts": `
import { defineSupport } from "@lotun/vitest-cucumber";

const { Given, Before, BeforeAll } = defineSupport({
  world: () => ({ greeting: "" }),
});

let ready = false;
BeforeAll(() => {
  ready = true;
});
Before((world) => {
  world.greeting = "hello";
});
Given("a step", (world) => {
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
    // One row per name: each instance's test is named alike (their files' lines below tell them apart).
    tests({ "A > Passing": "passed", "B > Passing": "passed" }),
    output(/✓ +one +features\/a\.feature/),
    output(/✓ +two +features\/a\.feature/),
    output(/✓ +one +features\/b\.feature/),
    output(/✓ +two +features\/b\.feature/),
  ],
});
