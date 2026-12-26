// What a test step result's status means for its run and its test, in one place:
// - `shouldCauseFailure` (a port of cucumber 13.3.0's, `lib/runtime/helpers.ts`): whether a
//   scenario's worst status fails its run, by the run's options (a dry run never fails, `PENDING`
//   only with `strict`): the run's success (`../runner.ts`);
// - `isUnexplained`: the statuses that fail a test with no error of their own (undefined, pending,
//   ambiguous): the run query's `firstUnexplained` (`./runQuery.ts`), which a host's summary and a skipped
//   test's note start from. `PENDING` is one whatever `strict` says.
// Anywhere.
import { TestStepResultStatus } from "@cucumber/messages";

/** Cucumber's `shouldCauseFailure`. */
export const shouldCauseFailure = (
  status: TestStepResultStatus,
  { dryRun, strict }: { dryRun: boolean; strict: boolean },
) => {
  if (dryRun) {
    return false;
  }
  const failureStatuses: string[] = [
    TestStepResultStatus.AMBIGUOUS,
    TestStepResultStatus.FAILED,
    TestStepResultStatus.UNDEFINED,
  ];
  if (strict) {
    failureStatuses.push(TestStepResultStatus.PENDING);
  }
  return failureStatuses.includes(status);
};

const unexplained = new Set(["AMBIGUOUS", "UNDEFINED", "PENDING"]);

/** Whether `status` fails its test without an error of its own: undefined, pending or ambiguous. */
export const isUnexplained = (status: string) => unexplained.has(status);
