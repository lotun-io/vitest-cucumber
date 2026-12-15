import { testCase } from "../../utils/cases.ts";
import { expect } from "../../utils/expect/index.ts";
import { project } from "./_meta.ts";

export default testCase({
  name: "hooks run in cucumber's order, each given what it's for",
  files: project(
    `
import { Status } from "@lotun/vitest-cucumber";
import { After, AfterAll, AfterStep, Before, BeforeAll, BeforeStep, log } from "./api.ts";

// The scenario's run, as its first hook has it: one id for every hook of that run.
let started = "";

BeforeAll((context) => {
  log(\`BeforeAll 1 \${JSON.stringify(context)}\`);
  context.opened.push("db");
});
BeforeAll(() => log("BeforeAll 2"));
Before((world, { gherkinDocument, pickle, testCaseStartedId }) => {
  world.name = pickle.name;
  started = testCaseStartedId;
  log(\`Before 1 \${pickle.name} of \${String(gherkinDocument.feature?.name)}\`);
});
Before((world) => log(\`Before 2 \${world.name}\`));
BeforeStep((_world, { pickleStep }) => log(\`BeforeStep 1 \${pickleStep.text}\`));
BeforeStep(() => log("BeforeStep 2"));
AfterStep((_world, { pickleStep, result, testCaseStartedId }) =>
  log(
    \`AfterStep 1 \${pickleStep.text} \${result?.status}\${testCaseStartedId === started ? "" : " in another run"}\`,
  ),
);
AfterStep(() => log("AfterStep 2"));
After((world, { result, testCaseStartedId }) =>
  log(
    \`After 1 \${world.name} \${String(result?.status)}, Status.PASSED: \${String(result?.status === Status.PASSED)}\${testCaseStartedId === started ? "" : " in another run"}\`,
  ),
);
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
Before 1 One of Order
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
After 1 One PASSED, Status.PASSED: true
Before 1 Two of Order
Before 2 Two
BeforeStep 1 step c
BeforeStep 2
step c
AfterStep 2
AfterStep 1 step c PASSED
After 2
After 1 Two PASSED, Status.PASSED: true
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
Before 1 One of Order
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
After 1 One PASSED, Status.PASSED: true
Before 1 Two of Order
Before 2 Two
BeforeStep 1 step c
BeforeStep 2
step c
AfterStep 2
AfterStep 1 step c PASSED
After 2
After 1 Two PASSED, Status.PASSED: true
`,
      ),
    ),
  ],
});
