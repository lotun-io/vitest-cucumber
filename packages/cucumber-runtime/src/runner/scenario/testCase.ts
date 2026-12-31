// A scenario's test case as a host has it (`ScenarioRun["testCase"]`): it gets one and gives it back
// for a retry, and reads nothing of it. What's inside is `@cucumber/core`'s, whose types aren't ours to
// promise: this file alone puts it in and takes it out. Anywhere.
import type { AssembledTestCase } from "@cucumber/core";

const planned = Symbol("planned");

/** A scenario's test case, planned: give it back to run the scenario again. */
export interface TestCase {
  readonly [planned]: unknown;
}

/** `assembled` as the host's. */
export const testCaseOf = (assembled: AssembledTestCase): TestCase => ({
  [planned]: assembled,
});

/** What `testCase` was made of. */
export const assembledOf = (testCase: TestCase) =>
  testCase[planned] as AssembledTestCase;
