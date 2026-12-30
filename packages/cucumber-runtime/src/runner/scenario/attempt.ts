// One attempt at a test case, what its hooks (`./scenarioHooks.ts`) and steps (`./stepRunner.ts`)
// share: its Worlds, its time, its results so far, whether it's cancelled, and how a definition of
// it runs (`invoke`).
//
// - The Worlds, each builder's its own, are made first (`../code/makers.ts`; none in a dry run). A maker
//   counts as its builder's first Before hook: once one fails no Before hook or step runs, and of the
//   After hooks, those of a builder whose World wasn't made don't either. The maker's failure is the
//   test case's (`worlds.failure`), of no test step.
// - Its limits (`Timeouts`): each function its own timeout, else its kind's (`hook`, a hook's, a
//   World's maker's and a transformer's; `step`); what has neither shares the scenario's time
//   (`scenario`, `../code/sharedTime.ts`), the After hooks a fresh one of the same length.
// - A definition's arguments: cucumber's (a step: its arguments' values, then its data table and doc
//   string; a hook: its hook parameter), the last kept apart (`Invocation`'s `data`), and the scenario
//   and step it runs for, given to its code as its call's convention has it (`ConventionRules`'
//   `call`), with its builder's World.
// - What the user's code gets of the pickle and the document is a copy (`forUser`), the pickle's made
//   once as the attempt starts, the document's once for its file (`TestCaseRun["documentCopy"]`): the
//   runtime reads its own, so writing to them changes no hook, step or attempt that runs. Cucumber
//   hands over its own objects.
// - Its Worlds' makers get its own attachment recorder: what a step it stopped waiting for attaches
//   late is cucumber's error, never the next test case's. It's the runtime's `attach` too while it
//   runs (`TestCaseRun["attaching"]`).
// - The host's cancel (`signal`): what's running is told to stop and waited for, within its limit
//   (`../code/userCode.ts`), its around no longer awaited. It's `SKIPPED`, however it ends (nothing
//   running: the next to run is, its code not called), and so is the rest. What cleans up is never
//   cancelled, nor told of it. Cancelled with nothing left to run but that, the test case keeps its
//   result.
// Anywhere.
import type { AssembledTestCase } from "@cucumber/core";
import type { GherkinDocument, Pickle, PickleStep } from "@cucumber/messages";
import type { Around, ScenarioInfo } from "../../types/around.ts";
import type { RecordAttachment } from "../../types/attachments.ts";
import type {
  Invocation,
  MakeSnippet,
  SkipRemainingHooks,
} from "../../types/convention.ts";
import type { ResolvedEnvironment } from "../../types/runtimeEnvironment.ts";
import type { Definition, SupportCode } from "../../types/supportCode.ts";
import { RuntimeError } from "../../utils/errors.ts";
import { jsonCopy } from "../../utils/jsonCopy.ts";
import { type DefinitionCall, runDefinition } from "../code/definition.ts";
import type { HookRun } from "../code/hooks.ts";
import { type Made, nothingMade } from "../code/makers.ts";
import { createScenarioControls } from "../code/scenarioControls.ts";
import { createSharedTime, type SharedTime } from "../code/sharedTime.ts";
import type { RunBounds } from "../code/userCode.ts";
import { createClock } from "../results/clock.ts";
import type { FailedOutcome } from "../results/failure.ts";
import type { RunQuery } from "../results/runQuery.ts";
import { createTestStepResults } from "./testStepResults.ts";

export interface TestCaseRun {
  /** The user's code's copy of its document: the runtime's own is the query's. */
  documentCopy: GherkinDocument;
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
  /** The host's settings, with the defaults (`../../types/runtimeEnvironment.ts`). */
  environment: ResolvedEnvironment;
  /** An undefined step's snippet (the run's settings': `createRuntime`'s `settings`). */
  makeSnippet: MakeSnippet;
  /**
   * Makes the Worlds, each builder's its own (`../code/makers.ts`), given what the run's functions
   * are, the scenario's time, if it has one, and the test case's `attach`.
   */
  makeWorlds: (
    bounds: RunBounds,
    scenarioTime: SharedTime | undefined,
    attach: RecordAttachment,
  ) => Promise<Made>;
  /** Makes `record` the runtime's `attach` while this test case runs (`../runner.ts`). */
  attaching(record: RecordAttachment): void;
}

/** What `invoke` runs a definition with. */
interface InvokeOptions extends Pick<
  DefinitionCall<ScenarioInfo>,
  "info" | "limitOf" | "bounds"
> {
  /**
   * What it gets besides its scenario, or why its arguments couldn't be made: the failure of each
   * transformer that failed.
   */
  invocationOf: () => Prepared | Promise<Prepared>;
}

type Prepared = Omit<Invocation, "scenario"> | FailedOutcome[];

/** The user's code's copies of `run`'s document and pickle, and the copied step of one of its own. */
const copiesOf = ({ documentCopy, pickle }: TestCaseRun) => {
  const own = jsonCopy(pickle);
  // Read once, before the user's code has them: by the ids the runtime's own steps have.
  const steps = new Map(own.steps.map((step) => [step.id, step]));
  return {
    gherkinDocument: documentCopy,
    pickle: own,
    stepOf: ({ id }: PickleStep) => {
      const step = steps.get(id);
      if (!step) {
        throw new RuntimeError("a step its pickle's copy hasn't", {
          kind: "internal",
        });
      }
      return step;
    },
  };
};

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
    total !== undefined && total > 0
      ? createSharedTime(total, environment.timers)
      : undefined;
  const scenarioTime = sharedTime();
  const cleanupTime = sharedTime();

  const worlds = dryRun
    ? nothingMade
    : await run.makeWorlds(bounds, scenarioTime, results.record);
  if (worlds.failure) {
    results.addFailed(worlds.failure);
  }
  /** The support's World, the user's. */
  const world = worlds.of(undefined);

  /**
   * Whether the cancel stopped something: what's left is skipped, but for what cleans up (until then
   * the next to run is stopped by it).
   */
  let cancelled = false;
  /** What decides whether its hooks run (`../code/hooks.ts`). */
  const hookRun: HookRun = {
    dryRun,
    skipRemainingHooks: run.skipRemainingHooks,
    unmade: worlds.unmade,
    isCancelled: () => cancelled,
  };
  /** Keeps the failures of the running test step, of what ran within `bounds`. */
  const fail = (failures: readonly FailedOutcome[], { signal }: RunBounds) => {
    results.addFailures(failures);
    cancelled ||= Boolean(signal?.aborted);
  };

  /** What the user's code gets of the scenario: its own copies. */
  const forUser = copiesOf(run);

  /**
   * Runs one of its definitions (`../code/definition.ts`), given its own builder's World and a `skip`
   * and `pending` of its own, inside the host's around, keeping its failures.
   */
  const invoke = async (
    definition: Definition,
    { invocationOf, ...call }: InvokeOptions,
  ) => {
    const controls = createScenarioControls({
      definition: call.info,
      transformError: call.bounds.transformError,
    });
    const outcome = await runDefinition({
      ...call,
      definition,
      controls,
      prepare: async () => {
        const invocation = await invocationOf();
        return Array.isArray(invocation)
          ? invocation
          : {
              call: (signal) =>
                definition.rules.call(
                  definition.code,
                  {
                    ...invocation,
                    scenario: {
                      pickle: forUser.pickle,
                      gherkinDocument: forUser.gherkinDocument,
                      skip: controls.skip,
                      pending: controls.pending,
                    },
                  },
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
    if (outcome.failures.length > 0) {
      fail(outcome.failures, call.bounds);
    }
    return outcome;
  };

  return {
    pickle: run.pickle,
    forUser,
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
    scenarioTime,
    cleanupTime,
    hookRun,
    fail,
    invoke,
  };
};

export type Attempt = Awaited<ReturnType<typeof startAttempt>>;
