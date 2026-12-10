import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "hooks run in cucumber's order, each given what it's for",
  files: project(
    `
import { After, AfterAll, AfterStep, Before, BeforeAll, BeforeStep, log } from "./api.ts";

BeforeAll((context) => {
  log(\`BeforeAll 1 \${JSON.stringify(context)}\`);
  context.opened.push("db");
});
BeforeAll(() => log("BeforeAll 2"));
Before((world, { pickle }) => {
  world.name = pickle.name;
  log(\`Before 1 \${pickle.name}\`);
});
Before((world) => log(\`Before 2 \${world.name}\`));
BeforeStep((_world, { pickleStep }) => log(\`BeforeStep 1 \${pickleStep.text}\`));
BeforeStep(() => log("BeforeStep 2"));
AfterStep((_world, { pickleStep, result }) =>
  log(\`AfterStep 1 \${pickleStep.text} \${result.status}\`),
);
AfterStep(() => log("AfterStep 2"));
After((world, { result }) => log(\`After 1 \${world.name} \${String(result?.status)}\`));
After(() => log("After 2"));
AfterAll((context) => log(\`AfterAll 1 \${context.opened.join()}\`));
AfterAll(() => log("AfterAll 2"));
`,
    {
      "features/order.feature": `
Feature: Order

  Scenario: One
    Given step a
    And step b

  Scenario: Two
    Given step c
`,
    },
  ),
  expect: [
    expect.vitest(
      expect.tests({ "Order > One": "passed", "Order > Two": "passed" }),
      expect.written(
        "log.txt",
        `
BeforeAll 1 {"parameters":{},"opened":[]}
BeforeAll 2
Before 1 One
Before 2 One
BeforeStep 1 step a
BeforeStep 2
step a
AfterStep 2
AfterStep 1 step a PASSED
BeforeStep 1 step b
BeforeStep 2
step b
AfterStep 2
AfterStep 1 step b PASSED
After 2
After 1 One PASSED
Before 1 Two
Before 2 Two
BeforeStep 1 step c
BeforeStep 2
step c
AfterStep 2
AfterStep 1 step c PASSED
After 2
After 1 Two PASSED
AfterAll 2
AfterAll 1 db
`,
      ),
    ),
    expect.storybook.ui(
      expect.stories({
        "empty-feature-order--one": {
          status: "passed",
          steps: ["✓ Given step a", "✓ And step b"],
        },
        "empty-feature-order--two": {
          status: "passed",
          steps: ["✓ Given step c"],
        },
      }),
      expect.written(
        "log.txt",
        `
BeforeAll 1 {"parameters":{},"opened":[]}
BeforeAll 2
Before 1 One
Before 2 One
BeforeStep 1 step a
BeforeStep 2
step a
AfterStep 2
AfterStep 1 step a PASSED
BeforeStep 1 step b
BeforeStep 2
step b
AfterStep 2
AfterStep 1 step b PASSED
After 2
After 1 One PASSED
Before 1 Two
Before 2 Two
BeforeStep 1 step c
BeforeStep 2
step c
AfterStep 2
AfterStep 1 step c PASSED
After 2
After 1 Two PASSED
`,
      ),
    ),
  ],
});
