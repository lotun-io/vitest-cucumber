// One test case, run as cucumber's test case runner runs one attempt (a port of 13.3.0's
// `lib/runtime/test_case_runner.ts`), in this order: the Worlds (`./attempt.ts`), the Before hooks
// (`./scenarioHooks.ts`), the steps (`./stepRunner.ts`), the After hooks. Each hook and step is a test
// step, with its messages (`./testStepResults.ts`).
//
// - Once a result isn't `PASSED`, later steps are skipped, the After hooks still run (they get the worst
//   result so far), in a test case without steps too (cucumber takes its After hooks for Before
//   ones).
// - An attempt is the host's (its number and whether more remain), its `willBeRetried` cucumber's
//   (a host's retries stop when it's false).
// Anywhere.
import type { AssembledTestCase, AssembledTestStep } from "@cucumber/core";
import { TestStepResultStatus } from "@cucumber/messages";
import type { FailedOutcome } from "../code/userCode.ts";
import { startAttempt, type TestCaseRun } from "./attempt.ts";
import { runCaseHooks } from "./scenarioHooks.ts";
import { runStep } from "./stepRunner.ts";

/**
 * A test case's three parts, as it runs: its Before hooks, its steps, its After hooks (the ones
 * core runs "even if preceding ones fail": `always`).
 */
const partsOf = ({ testSteps }: AssembledTestCase) => {
  const isHook = (testStep: AssembledTestStep) =>
    testStep.toMessage().hookId !== undefined;
  return {
    before: testSteps.filter((step) => isHook(step) && !step.always),
    steps: testSteps.filter((step) => !isHook(step)),
    after: testSteps.filter((step) => isHook(step) && step.always),
  };
};

/**
 * Runs `run`'s test case (one attempt): its worst result's status, whether it's retried, and its
 * World's failure, if a maker failed (a failure of no test step).
 */
export const runTestCase = async (
  run: TestCaseRun,
): Promise<{
  status: TestStepResultStatus;
  willBeRetried: boolean;
  failed?: FailedOutcome;
}> => {
  const { testCase, query } = run;
  const attempt = await startAttempt(run);
  const { results, worldFailure, testCaseStartedId, clock } = attempt;
  /** Cucumber's: retried only if its worst status is FAILED, and attempts remain. */
  const willBeRetried = () =>
    results.worst().status === TestStepResultStatus.FAILED &&
    run.moreAttemptsRemaining;
  const statusSoFar = () => ({
    status: results.worst().status,
    ...(worldFailure && { failed: worldFailure }),
  });

  query.update({
    testCaseStarted: {
      attempt: run.attempt,
      testCaseId: testCase.id,
      id: testCaseStartedId,
      timestamp: clock.timestamp(),
    },
  });
  const { before, steps, after } = partsOf(testCase);
  /** The failing step's error, which the After hooks get. */
  let error: unknown;
  try {
    await runCaseHooks(attempt, "Before", before);
    for (const testStep of steps) {
      await results.runTestStep(testStep, async () => {
        const outcome = await runStep(attempt, testStep);
        // A step's that ran (it has one: a skipped, undefined or ambiguous step hasn't), so an
        // After hook gets the failing step's error wherever it is: cucumber-js#3032's fix of
        // cucumber-js#3029 (cucumber 13.3.0 kept every step's, a skipped one's clearing it).
        if ("error" in outcome) {
          error = outcome.error;
        }
        return outcome.result;
      });
    }
    await run.stepsEnded(statusSoFar());
    await runCaseHooks(attempt, "After", after, () => ({
      result: results.worst(),
      error,
      willBeRetried: willBeRetried(),
    }));
  } finally {
    run.environment.scope.endTestCase();
  }
  const retried = willBeRetried();
  query.update({
    testCaseFinished: {
      testCaseStartedId,
      timestamp: clock.timestamp(),
      willBeRetried: retried,
    },
  });
  return { ...statusSoFar(), willBeRetried: retried };
};
