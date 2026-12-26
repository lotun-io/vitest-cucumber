// One attempt at a test case, what its hooks (`./scenarioHooks.ts`) and steps (`./stepRunner.ts`)
// share: its Worlds, its time, its results so far, whether it's cancelled, and how a definition of
// it runs (`invoke`).
//
// - The Worlds, each builder's its own, are made first (`../code/makers.ts`; none in a dry run). A maker
//   counts as its builder's first Before hook: once one fails no Before hook or step runs, and of the
//   After hooks, those of a builder whose World wasn't made don't either. The maker's failure is the
//   test case's (`worldFailure`), of no test step.
// - Its limits (`Timeouts`): each function its own timeout, else its kind's (`hook`, a hook's, a
//   World's maker's and a transformer's; `step`); what has neither shares the scenario's time
//   (`scenario`, `../code/sharedTime.ts`), the After hooks a fresh one of the same length.
// - A definition's arguments: cucumber's (a step: its arguments' values, then its data table and doc
//   string; a hook: its hook parameter), the last kept apart (`Invocation`'s `data`), given to its
//   code as its call's convention has it (`ConventionRules`' `call`), with its builder's World.
// - Its attachments are the runtime's `attach` while it runs (`TestCaseRun["attaching"]`: whoever
//   makes the World gives it to its `attach`).
// - The host's cancel (`signal`): what's running is told to stop and waited for a moment
//   (`../code/userCode.ts`), its around no longer awaited. It fails with the reason, or, if it ended
//   well, the next to run does, its code not called; the rest is skipped. What cleans up is never
//   cancelled, nor told of it. Cancelled with nothing left to run but that, the test case keeps its
//   result.
// Anywhere.
import type { AssembledTestCase } from "@cucumber/core";
import type {
  GherkinDocument,
  Pickle,
  TestStepResultStatus,
} from "@cucumber/messages";
import type { Around, ScenarioInfo } from "../../types/around.ts";
import type { RecordAttachment } from "../../types/attachments.ts";
import type {
  Invocation,
  MakeSnippet,
  SkipRemainingHooks,
} from "../../types/convention.ts";
import type { RunFailure } from "../../types/query.ts";
import type { ResolvedEnvironment } from "../../types/runtimeEnvironment.ts";
import type { Definition, SupportCode } from "../../types/supportCode.ts";
import {
  type DefinitionCall,
  failedDefinition,
  runDefinition,
} from "../code/definition.ts";
import type { HookRun } from "../code/hooks.ts";
import { type Made, nothingMade } from "../code/makers.ts";
import { createSharedTime, type SharedTime } from "../code/sharedTime.ts";
import type { FailedOutcome, RunBounds } from "../code/userCode.ts";
import { createClock } from "../results/clock.ts";
import type { RunQuery } from "../results/runQuery.ts";
import { createTestStepResults } from "./testStepResults.ts";

export interface TestCaseRun {
  gherkinDocument: GherkinDocument;
  pickle: Pickle;
  testCase: AssembledTestCase;
  support: SupportCode;
  /** A dry run: no hook runs, a defined step is skipped. */
  dryRun: boolean;
  newId: () => string;
  /** Its attempt, the host's, and whether more remain (cucumber's `willBeRetried`). */
  attempt: number;
  moreAttemptsRemaining: boolean;
  /** What each function of the run is given: its limits, the host's cancel (`../code/userCode.ts`). */
  bounds: RunBounds;
  skipRemainingHooks: SkipRemainingHooks;
  /**
   * The run's query, which its messages go to (each result's failures with it); its lookups, what
   * an around is told (a pickle step's Gherkin step, its keyword; a step definition; a hook).
   */
  query: RunQuery;
  /** The host's around of this run (`runScenario`'s), if any. */
  around: Around<ScenarioInfo> | undefined;
  /** Told once no step is left to run, with the worst status so far: the After hooks wait for it. */
  stepsEnded: (ended: {
    status: TestStepResultStatus;
    failed?: FailedOutcome;
  }) => Promise<void> | void;
  /** The host's settings, with the defaults (`../../types/runtimeEnvironment.ts`). */
  environment: ResolvedEnvironment;
  /** An undefined step's snippet (the run's settings': `createRuntime`'s `settings`). */
  makeSnippet: MakeSnippet;
  /**
   * Makes the Worlds, each builder's its own (`../code/makers.ts`), given what the run's functions
   * are and the scenario's time, if it has one.
   */
  makeWorlds: (
    bounds: RunBounds,
    scenarioTime: SharedTime | undefined,
  ) => Promise<Made>;
  /** Makes `record` the runtime's `attach` while this test case runs (`../runner.ts`). */
  attaching(record: RecordAttachment): void;
}

/** What `invoke` runs a definition with. */
interface InvokeOptions extends Pick<
  DefinitionCall<ScenarioInfo>,
  "info" | "limitOf" | "bounds"
> {
  /** Its arguments, or why they couldn't be made (a transformer failed). */
  invocationOf: () =>
    Invocation | FailedOutcome | Promise<Invocation | FailedOutcome>;
}

/** Starts an attempt at `run`'s test case: its Worlds made, nothing of it run yet. */
export const startAttempt = async (run: TestCaseRun) => {
  const { support, dryRun, query, environment, bounds } = run;
  const clock = createClock(environment.timers);
  const testCaseStartedId = run.newId();
  const results = createTestStepResults({
    testCaseStartedId,
    dryRun,
    query,
    clock,
  });
  run.attaching(results.record);

  /** What has no limit of its own shares it, if the run has one; the After hooks, the second. */
  const { scenario: total } = bounds.timeouts;
  const sharedTime = () =>
    total !== undefined && total >= 0
      ? createSharedTime(total, environment.timers)
      : undefined;
  const scenarioTime = sharedTime();
  const cleanupTime = sharedTime();

  const worlds = dryRun
    ? nothingMade
    : await run.makeWorlds(bounds, scenarioTime);
  if (worlds.failure) {
    results.add(failedDefinition(worlds.failure).result);
  }
  /** The support's World, the user's. */
  const world = worlds.of(undefined);

  /**
   * Whether something failed cancelled: what's left is skipped, but for what cleans up (until then
   * the next to run fails with the reason).
   */
  let cancelled = false;
  /** What decides whether its hooks run (`../code/hooks.ts`). */
  const hookRun: HookRun = {
    dryRun,
    skipRemainingHooks: run.skipRemainingHooks,
    unmade: worlds.unmade,
    isCancelled: () => cancelled,
  };
  /** Keeps a failure of the running test step, of what ran within `bounds`. */
  const fail = (failure: RunFailure, { signal }: RunBounds) => {
    results.addFailure(failure);
    cancelled ||= Boolean(signal?.aborted);
  };

  /**
   * Runs one of its definitions (`../code/definition.ts`), given its own builder's World, inside
   * the host's around, keeping its failure.
   */
  const invoke = async (
    definition: Definition,
    { invocationOf, ...call }: InvokeOptions,
  ) => {
    const outcome = await runDefinition({
      ...call,
      definition,
      prepare: async () => {
        const invocation = await invocationOf();
        return "failure" in invocation
          ? invocation
          : {
              call: (signal) =>
                definition.rules.call(
                  definition.code,
                  invocation,
                  worlds.of(definition.builder),
                  signal,
                ),
            };
      },
      clock,
      // Cucumber's `world` is the test case's while its definitions run (their arguments' too).
      inScope: (code) => environment.scope.withWorld(world, code),
      around: run.around,
    });
    if (outcome.failure) {
      fail(outcome.failure, call.bounds);
    }
    return outcome;
  };

  return {
    gherkinDocument: run.gherkinDocument,
    pickle: run.pickle,
    testCaseStartedId,
    support,
    environment,
    bounds,
    query,
    clock,
    newId: run.newId,
    makeSnippet: run.makeSnippet,
    dryRun,
    results,
    worlds,
    world,
    worldFailure: worlds.failure,
    scenarioTime,
    cleanupTime,
    hookRun,
    fail,
    invoke,
  };
};

export type Attempt = Awaited<ReturnType<typeof startAttempt>>;
