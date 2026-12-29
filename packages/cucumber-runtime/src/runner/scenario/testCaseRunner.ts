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
import type { FailedOutcome } from "../results/failure.ts";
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
  /** Whether the run's cancel stopped it: it didn't succeed, whatever its status. */
  cancelled: boolean;
  failed?: FailedOutcome;
}> => {
  const { testCase, query } = run;
  const attempt = await startAttempt(run);
  const { results, worlds, testCaseStartedId, clock } = attempt;
  /** Cucumber's: retried only if its worst status is FAILED, and attempts remain. */
  const willBeRetried = () =>
    results.worst().status === TestStepResultStatus.FAILED &&
    run.moreAttemptsRemaining;

  query.update({
    testCaseStarted: {
      attempt: run.attempt,
      testCaseId: testCase.id,
      id: testCaseStartedId,
      timestamp: clock.timestamp(),
    },
  });
  const { before, steps, after } = partsOf(testCase);
  try {
    await runCaseHooks(attempt, "Before", before);
    for (const testStep of steps) {
      await results.runTestStep(testStep, () => runStep(attempt, testStep));
    }
    await runCaseHooks(attempt, "After", after, () => ({
      result: results.worst(),
      // The error behind that result, whatever failed first. Cucumber gives its last step's alone, a
      // skipped one's none (13.3.0: cucumber-js#3029, its fix cucumber-js#3032, the failing step's).
      error: results.firstError(),
      errors: results.errors(),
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
  return {
    status: results.worst().status,
    ...(worlds.failure && { failed: worlds.failure }),
    willBeRetried: retried,
    cancelled: results.isCancelled(),
  };
};
