// A test case's test steps as they run: each one's messages (`testStepStarted`, `testStepFinished`,
// its attachments), its result and its failures, and the worst result so far. Anywhere.
import type { AssembledTestStep } from "@cucumber/core";
import {
  getWorstTestStepResult,
  type TestStepResult,
  TestStepResultStatus,
} from "@cucumber/messages";
import type { RecordAttachment } from "../../types/attachments.ts";
import type { RunFailure } from "../../types/query.ts";
import { failedDefinition } from "../code/definition.ts";
import { type Clock, noDuration } from "../results/clock.ts";
import {
  type FailedOutcome,
  failuresOf,
  firstFailed,
} from "../results/failure.ts";
import type { RunQuery } from "../results/runQuery.ts";

/** Cucumber's error for an attachment with no step or hook running. */
export const notAttaching =
  "Cannot attach when a step/hook is not running. Ensure your step/hook waits for the attach to finish.";

export const createTestStepResults = ({
  testCaseStartedId,
  dryRun,
  query,
  clock,
}: {
  testCaseStartedId: string;
  dryRun: boolean;
  query: RunQuery;
  clock: Clock;
}) => {
  const results: TestStepResult[] = [];
  /** The test step running, if one is. */
  let currentTestStepId: string | undefined;
  /** Its failures: its definitions' real errors (the run query's, `Finished`). */
  let failures: RunFailure[] = [];
  /** What failed or stopped anything so far, in order: what the After hooks get. */
  const failed: FailedOutcome[] = [];

  /** An attachment of the step or hook running, as cucumber's runtime emits it (else its error). */
  const record: RecordAttachment = (attachment) => {
    if (currentTestStepId === undefined) {
      throw new Error(notAttaching);
    }
    query.update({
      attachment: {
        ...attachment,
        testCaseStartedId,
        testStepId: currentTestStepId,
        timestamp: clock.timestamp(),
      },
    });
  };

  return {
    record,
    /** The worst result so far: none, `PASSED` (a dry run's, `SKIPPED`). */
    worst: (): TestStepResult =>
      results.length === 0
        ? {
            status: dryRun
              ? TestStepResultStatus.SKIPPED
              : TestStepResultStatus.PASSED,
            duration: noDuration(),
          }
        : getWorstTestStepResult(results),
    /** The error of the first that failed so far, as cucumber's hooks get it. */
    firstError: () => firstFailed(failed)?.error,
    /** Whether the run's cancel stopped anything. */
    isCancelled: () =>
      failed.some(({ failure }) => failure.stopped === "cancelled"),
    /** Every error so far, in a list of its own. */
    errors: () => failed.map(({ asError }) => asError),
    /** Counts a failure of no test step (a World's maker's, the host's). */
    addFailed: (outcome: FailedOutcome) => {
      results.push(failedDefinition([outcome]).result);
      failed.push(...failuresOf(outcome));
    },
    /** Keeps `outcomes` with the running test step's failures (its result counts as it ends). */
    addFailures: (outcomes: readonly FailedOutcome[]) => {
      failures.push(...outcomes.map(({ failure }) => failure));
      failed.push(...outcomes);
    },
    /** Runs a test step (`run`: its result), with its messages: its status. */
    runTestStep: async (
      { id: testStepId }: AssembledTestStep,
      run: () => Promise<TestStepResult>,
    ) => {
      query.update({
        testStepStarted: {
          testCaseStartedId,
          testStepId,
          timestamp: clock.timestamp(),
        },
      });
      failures = [];
      currentTestStepId = testStepId;
      let testStepResult: TestStepResult;
      try {
        testStepResult = await run();
      } finally {
        currentTestStepId = undefined;
      }
      results.push(testStepResult);
      query.update(
        {
          testStepFinished: {
            testCaseStartedId,
            testStepId,
            testStepResult,
            timestamp: clock.timestamp(),
          },
        },
        failures,
      );
      return testStepResult.status;
    },
  };
};
