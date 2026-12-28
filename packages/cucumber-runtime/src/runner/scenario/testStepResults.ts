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
import type { FailedOutcome } from "../results/failure.ts";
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
  /** The first error so far, whatever failed: what the After hooks get. */
  let firstError: Error | string | undefined;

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
    firstError: () => firstError,
    /** Counts a failure of no test step (a World's maker's, the host's). */
    addFailed: (outcome: FailedOutcome) => {
      results.push(failedDefinition([outcome]).result);
      firstError ??= outcome.error;
    },
    /** Keeps `failed` with the running test step's failures (its result counts as it ends). */
    addFailures: (failed: readonly FailedOutcome[]) => {
      failures.push(...failed.map(({ failure }) => failure));
      firstError ??= failed[0]?.error;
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
