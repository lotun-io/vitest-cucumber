// The runtime (`createRuntime`): cucumber's runs, as cucumber's executor runs them (a port of
// 13.3.0's `lib/runtime/executor.ts`). A run is the BeforeAll hooks, one attempt at one scenario
// (`./scenario/testCaseRunner.ts`), or the AfterAll hooks (in reverse); its outcome is a `Run`, its
// messages and real errors in its query (`./results/runQuery.ts`).
//
// - The conventions and settings are the caller's, taken as given: the runtime has none of its own
//   and merges nothing. A call of the support code replaces a setting (`setDefaultTimeout`, the
//   project's `makeWorld`, …).
// - The host's `beforeAll`, its scenarios and its `afterAll` are one run together (`startRun`): `afterAll`
//   ends it, and whatever comes next starts another. Each of the two is called once a run: again, it's
//   the host's error.
// - The contexts are made once per run, before anything else of it, whether anything
//   reads them or not (`./code/makers.ts`), none in a dry run. One that fails is the error of
//   the BeforeAll hooks' run and of each scenario, none of which runs; never of the AfterAll hooks',
//   which clean up: they run for each builder whose own was made, or that has no maker
//   (`./code/hooks.ts`).
// - A cancel (`signal`) stops a scenario, or the BeforeAll hooks and the contexts' makers; never the
//   AfterAll hooks: they clean up.
// - A scenario's run that throws (a bug of the runtime's or the host's) fails, as cucumber's does: its
//   `testRunFinished` has the error as its `exception`.
// - The host chooses what runs, in which order and how often, one run at a time: `attach` reads the
//   one running test case.
// No state but each runtime's own. Anywhere.
import { type DefinedTestRunHook, makeTestPlan } from "@cucumber/core";
import {
  type Envelope,
  type GherkinDocument,
  type Pickle,
  TestStepResultStatus,
} from "@cucumber/messages";

import { resolveEnvironment } from "../environment/resolve.ts";
import type { RunHookInfo } from "../types/around.ts";
import type { AttachmentBody, RecordAttachment } from "../types/attachments.ts";
import type { Conventions, Settings } from "../types/convention.ts";
import type {
  Run,
  RunHooksOptions,
  RunOptions,
  ScenarioControl,
  ScenarioRun,
} from "../types/run.ts";
import type { RuntimeEnvironment } from "../types/runtimeEnvironment.ts";
import type { Definition, SupportCall } from "../types/supportCode.ts";
import { deepFreeze } from "../utils/deepFreeze.ts";
import { RuntimeError } from "../utils/errors.ts";
import { IdGenerator } from "../utils/idGenerator.ts";
import { defaultRunOptions } from "../utils/runOptions.ts";
import { withDefaults } from "../utils/withDefaults.ts";
import {
  type DefinitionOutcome,
  runDefinition,
  skippedResult,
} from "./code/definition.ts";
import { hookBounds, hookLimit, runHooks } from "./code/hooks.ts";
import { createMakers, type Made, nothingMade } from "./code/makers.ts";
import { createSharedTime } from "./code/sharedTime.ts";
import { askedOnce } from "./code/transformedError.ts";
import { functionLimit, type RunBounds, runUserCode } from "./code/userCode.ts";
import { createClock } from "./results/clock.ts";
import {
  type FailedOutcome,
  failureOf,
  failuresOf,
} from "./results/failure.ts";
import { createGherkinIndexes } from "./results/gherkinIndex.ts";
import { createRunQuery, type RunQuery } from "./results/runQuery.ts";
import { shouldCauseFailure } from "./results/statuses.ts";
import { assembledOf, type TestCase, testCaseOf } from "./scenario/testCase.ts";
import { runTestCase } from "./scenario/testCaseRunner.ts";
import { notAttaching } from "./scenario/testStepResults.ts";
import { conventionRules } from "./support/conventions.ts";
import { buildSupportCode } from "./support/supportCode.ts";

/**
 * What a runtime is made of: its support code's calls, the conventions they're read and called by,
 * the settings a run starts with, and what may be left to the defaults.
 */
export interface RuntimeOptions {
  /**
   * The support code's calls (`Given`, `Before`, … as plain data), built into its library as the
   * runtime is made (`./support/supportCode.ts`: a wrong call's error is thrown here).
   */
  calls: readonly SupportCall[];
  /** Cucumber's run options. Default: cucumber's (`defaultRunOptions`). */
  options?: Partial<RunOptions>;
  /** The host's settings (`RuntimeEnvironment`). Default: each one's own. */
  environment?: RuntimeEnvironment;
  /**
   * The conventions the calls are read and called by, by name (`ConventionRules`): every name a
   * call gives (`SupportCall["convention"]`; one that's none, the runtime's error as it's made). A
   * preset's (`createPreset(name).convention`), changed by a spread or not, or the caller's own.
   */
  conventions: Conventions;
  /**
   * What a run starts with (`Settings`): a preset's (`createPreset(name).settings`), changed by a
   * spread or not; the project's own calls replace its makers, the limits and `parallelCanAssign`.
   */
  settings: Settings;
  /** The messages' ids. Default: random UUIDs. */
  newId?: () => string;
}

/**
 * A runtime (`createRuntime`): its BeforeAll hooks, a scenario's attempt, its AfterAll hooks. Written
 * out, not `createRuntime`'s inferred type: the declarations of a package that exports a runtime then
 * name this one, not the types of packages it has no dependency on (TypeScript's error under pnpm).
 */
export interface Runtime {
  /** The support code's messages (its definitions, hooks, parameter types), before any run's. */
  supportMessages: () => readonly Envelope[];
  /**
   * Adds an attachment of the running test case's step or hook to its messages (its ids and time
   * the runtime's: the test case's `record`); none running, cucumber's error. For a host that
   * makes a World another way: a World's maker gets its own test case's (`WorldRun["attach"]`).
   * It changes no result.
   */
  attach: RecordAttachment;
  /**
   * Whether `pickle` may start while `inProgress` run: the support code's `setParallelCanAssign`
   * function's answer, read as cucumber reads it (truthy: yes; `undefined` no), else the
   * settings' (always). For a host's scheduler: the runtime never asks it.
   */
  parallelCanAssign: (pickle: Pickle, inProgress: readonly Pickle[]) => boolean;
  /**
   * Runs the BeforeAll hooks the `filter` takes (cucumber's `runBeforeAllHooks`: a host's
   * coordinator its `"COORDINATOR"` ones, a worker its `"WORKER"` ones; default: every one).
   */
  beforeAll: (options?: RunHooksOptions) => Promise<Run>;
  /** Runs the AfterAll hooks the `filter` takes, in reverse (cucumber's `runAfterAllHooks`). */
  afterAll: (options?: RunHooksOptions) => Promise<Run>;
  /**
   * Runs the host's own `code`, what it does before or after a scenario (a story's loading), as a
   * hook's: its limit `hook`, else `scenario`'s time, all of it; its own signal; a cancel waited for
   * within its limit. Gives what it returned, throws its failure. `name`: what its timeout calls it
   * (`Story timed out in 700ms`).
   */
  runHostCode: (
    hostCode: Omit<ScenarioControl, "around"> & {
      name: string;
      code: (signal: AbortSignal) => unknown;
    },
  ) => Promise<unknown>;
  /**
   * Runs one attempt of `pickle`, of `gherkinDocument`, as cucumber's test case runner runs an attempt:
   * a retry's test case its previous attempt's (`testCase`, sent with it), else its own,
   * assembled. The options are `RunControl`'s and `ScenarioControl`'s. A World's maker that fails
   * is the attempt's failure (`Query["testRunFailures"]`), of no test step, as is a test case that
   * can't be planned (a step's text two parameter types take). Both are frozen, with everything in
   * them: the user's code gets them as they are.
   */
  runScenario: (
    scenario: ScenarioControl & {
      gherkinDocument: GherkinDocument;
      pickle: Pickle;
      attempt?: number | undefined;
      moreAttemptsRemaining?: boolean | undefined;
      testCase?: TestCase | undefined;
    },
  ) => Promise<ScenarioRun>;
}

/** A BeforeAll or AfterAll hook to run. */
interface RunHook {
  /** As the host sees it: its filter, its around. */
  runHook: RunHookInfo;
  definition: Definition;
  builder: object | undefined;
}

export const createRuntime = ({
  calls,
  options,
  environment: host,
  conventions,
  settings: startsWith,
  newId = IdGenerator.uuid(),
}: RuntimeOptions): Runtime => {
  const environment = resolveEnvironment(host);
  const rulesOf = conventionRules(conventions);
  const { makeSnippet } = startsWith;
  const support = buildSupportCode(calls, {
    newId,
    parameterTypes: environment.parameterTypes,
    rulesOf,
    coordinator: startsWith.coordinator,
  });
  /** The run's settings: what it starts with, each replaced by its settings call's (the last one). */
  const settings = { ...startsWith, ...support.settings };
  const { skipRemainingHooks } = settings;
  const clock = createClock(environment.timers);
  /** The errors the hosts gave (`TransformError`). */
  const givenErrors = new WeakSet<object>();
  /** What each function of a run is given: `control`'s limits over the settings', its cancel. */
  const boundsOf = ({
    timeouts,
    signal,
    beforeDefinitionStart,
    beforeFailure,
    transformError,
  }: ScenarioControl): RunBounds => ({
    uncaught: environment.uncaught,
    timers: environment.timers,
    timeouts: withDefaults(settings.timeouts, timeouts),
    signal,
    beforeDefinitionStart,
    beforeFailure,
    transformError: askedOnce(transformError, givenErrors),
  });
  const { strict, dryRun, ...run } = withDefaults(defaultRunOptions, options);
  // The runtime's own copy of the world parameters: the context's factory gets it as it is, so
  // what a BeforeAll hook changes on the context's parameters, a World made from the context sees.
  const worldParameters: unknown = structuredClone(run.worldParameters);
  /** The running test case's attachment recorder (its `record`), while one runs. */
  let attaching: RecordAttachment | undefined;
  /**
   * Adds an attachment of the running test case's step or hook to its messages (its ids and time
   * the runtime's: the test case's `record`); none running, cucumber's error. It changes no result.
   */
  const attach = (attachment: AttachmentBody) => {
    if (!attaching) {
      throw new Error(notAttaching);
    }
    attaching(attachment);
  };
  /** Starts a run: its contexts (a dry run's: none), what makes its Worlds, on parameters of its own. */
  const startRun = (bounds: RunBounds) => {
    const { makeContexts, makeWorlds } = createMakers({
      support,
      settings,
      worldParameters: structuredClone(worldParameters),
    });
    return {
      contexts: dryRun ? Promise.resolve(nothingMade) : makeContexts(bounds),
      makeWorlds,
      /** Whether its BeforeAll hooks were run. */
      begun: false,
    };
  };
  /** The run going on: from the first `beforeAll` or scenario to `afterAll`. */
  let current: ReturnType<typeof startRun> | undefined;
  const currentRun = (bounds: RunBounds) => (current ??= startRun(bounds));
  /** The run going on, its BeforeAll hooks to be run now. */
  const beginRun = (bounds: RunBounds) => {
    const run = currentRun(bounds);
    if (run.begun) {
      throw new RuntimeError(
        "beforeAll() was already called: call afterAll() before you call it again",
        { kind: "internal" },
      );
    }
    run.begun = true;
    return run;
  };
  /** The run going on, its AfterAll hooks to be run now: whatever comes next is another's. */
  const endRun = () => {
    const run = current;
    if (!run) {
      throw new RuntimeError(
        "afterAll() has no run to end: it was already called, or nothing ran before it",
        { kind: "internal" },
      );
    }
    current = undefined;
    return run;
  };

  /**
   * Runs a BeforeAll or AfterAll hook's code (cucumber's `runTestRunHook`), given its own builder's
   * context, inside the host's `around` if it gave one.
   */
  const callRunHook = async (
    { definition, runHook }: RunHook,
    contexts: Made,
    around: RunHooksOptions["around"],
    bounds: RunBounds,
  ): Promise<DefinitionOutcome> => {
    const outcome = await runDefinition({
      definition,
      info: runHook,
      prepare: () => ({
        call: (signal) =>
          definition.rules.runHookCall(contexts.of(definition.builder), signal),
      }),
      limitOf: hookLimit(runHook.kind, definition.ownTimeout, bounds.timeouts),
      bounds,
      clock,
      // Cucumber's `context` is the support's.
      inScope: (run) =>
        environment.scope.withContext(contexts.of(undefined), run),
      around,
    });
    // What it returns says nothing (cucumber's: no "skipped", no "pending").
    return outcome.failures.length > 0
      ? outcome
      : {
          result: { ...outcome.result, status: TestStepResultStatus.PASSED },
          failures: [],
        };
  };

  /**
   * A crash's `testRunFinished` (a run that couldn't go on): the text of what failed it (`failed`) its
   * `exception`, as cucumber's message has it, with the real errors behind it.
   */
  const crashed = (query: RunQuery, failed: FailedOutcome) => {
    const { exception } = failed.text;
    query.update(
      {
        testRunFinished: {
          testRunStartedId: "",
          success: false,
          timestamp: clock.timestamp(),
          ...(exception && { exception }),
        },
      },
      failuresOf(failed).map(({ failure }) => failure),
    );
  };

  /** The documents and pickles frozen already: a file's other scenarios and a retry have them again. */
  const frozen = new WeakSet<object>();
  /** Freezes the host's `data`, once: the user's code gets it as it is. */
  const freeze = (data: GherkinDocument | Pickle) => {
    if (!frozen.has(data)) {
      frozen.add(deepFreeze(data));
    }
  };

  /** What its scenarios look up in a document, read once. */
  const gherkinIndexOf = createGherkinIndexes();

  /** The test case of `pickle`, of `document`, planned (its steps matched), its messages `query`'s. */
  const planned = (
    document: GherkinDocument,
    pickle: Pickle,
    query: RunQuery,
  ): TestCase => {
    const plan = makeTestPlan(
      {
        gherkinDocument: gherkinIndexOf(document).only(pickle.astNodeIds[0]),
        pickles: [pickle],
        supportCodeLibrary: support.library,
        testRunStartedId: "",
      },
      { newId },
    );
    for (const envelope of plan.toEnvelopes()) {
      query.update(envelope);
    }
    const [assembled] = plan.testCases;
    if (!assembled) {
      throw new RuntimeError("no test case for the scenario", {
        kind: "internal",
      });
    }
    return testCaseOf(assembled);
  };

  /** Each of `hooks` of `kind`, as the host sees it and with its definition. */
  const runHooksOf = (
    kind: RunHookInfo["kind"],
    hooks: readonly DefinedTestRunHook[],
  ) =>
    hooks.map((hook): RunHook => {
      const message = support.query.hook(hook.id);
      if (!message) {
        throw new RuntimeError("a run hook without its message", {
          kind: "internal",
        });
      }
      const definition = support.definitionOf(hook.fn);
      return {
        runHook: {
          kind,
          name: hook.name,
          on: definition.on ?? "WORKER",
          hook: message,
        },
        definition,
        builder: definition.builder,
      };
    });

  /** Runs the `kind` hooks (`hooks` in the order they run), each with its messages. */
  const runTestRunHooks = async (
    kind: RunHookInfo["kind"],
    hooks: readonly RunHook[],
    { around, ...control }: Omit<RunHooksOptions, "filter">,
  ): Promise<Run> => {
    const query = createRunQuery({ support: support.query });
    const bounds = hookBounds(kind, boundsOf(control));
    // A context that failed: no BeforeAll hook, and the AfterAll hooks of what was made.
    const run = kind === "BeforeAll" ? beginRun(bounds) : endRun();
    const contexts = await run.contexts;
    let success = true;
    let cancelled = false;
    await runHooks(
      kind,
      hooks,
      {
        dryRun,
        skipRemainingHooks,
        unmade: contexts.unmade,
        isCancelled: () => cancelled,
      },
      async (hook, skip) => {
        const testRunHookStartedId = newId();
        // No run id: the runtime writes no `testRunStarted`, a run is its host's.
        query.update({
          testRunHookStarted: {
            testRunStartedId: "",
            id: testRunHookStartedId,
            hookId: hook.runHook.hook.id,
            timestamp: clock.timestamp(),
          },
        });
        const outcome: DefinitionOutcome = skip
          ? { result: skippedResult(), failures: [] }
          : await callRunHook(hook, contexts, around, bounds);
        query.update(
          {
            testRunHookFinished: {
              testRunHookStartedId,
              result: outcome.result,
              timestamp: clock.timestamp(),
            },
          },
          outcome.failures.map(({ failure }) => failure),
        );
        if (outcome.failures.length > 0) {
          success = false;
          cancelled ||= Boolean(bounds.signal?.aborted);
        }
        return outcome.result.status;
      },
    );
    // The AfterAll hooks only clean up: what couldn't run without the context said it.
    if (contexts.failure && kind === "BeforeAll") {
      crashed(query, contexts.failure);
      return { success: false, query };
    }
    return { success, query };
  };

  /**
   * `beforeAll` or `afterAll`: runs the `kind` hooks the options' `filter` takes (default: every one),
   * in reverse if `reversed`, each inside their `around`, if any.
   */
  const runHooksFrom =
    (
      kind: RunHookInfo["kind"],
      hooks: readonly DefinedTestRunHook[],
      reversed: boolean,
    ) =>
    async ({ filter = () => true, ...options }: RunHooksOptions = {}) => {
      const taken = runHooksOf(kind, hooks).filter(({ runHook }) =>
        filter(runHook),
      );
      return runTestRunHooks(kind, reversed ? taken.reverse() : taken, options);
    };

  return {
    supportMessages: () => support.query.envelopes(),
    attach,
    parallelCanAssign: (pickle, inProgress) =>
      Boolean(settings.parallelCanAssign(pickle, inProgress)),
    beforeAll: runHooksFrom(
      "BeforeAll",
      support.library.getAllBeforeAllHooks(),
      false,
    ),
    afterAll: runHooksFrom(
      "AfterAll",
      support.library.getAllAfterAllHooks(),
      true,
    ),
    runHostCode: async ({ name, code, ...control }) => {
      const bounds = boundsOf(control);
      const { hook, scenario = 0 } = bounds.timeouts;
      const outcome = await runUserCode({
        fn: (signal) => code(signal as AbortSignal),
        call: (signal) => ({ args: [signal], thisArg: undefined }),
        definition: { kind: "Host", name },
        limitOf: functionLimit({
          kind: "hook",
          own: undefined,
          fallback: hook,
          shares: () =>
            scenario > 0
              ? createSharedTime(scenario, environment.timers)
              : undefined,
        }),
        bounds,
        callback: false,
      });
      if (outcome.failure) {
        throw outcome.failure.value;
      }
      return outcome.result;
    },
    runScenario: async ({
      gherkinDocument,
      pickle,
      attempt = 0,
      moreAttemptsRemaining = false,
      testCase: retried,
      around,
      ...control
    }) => {
      // The scenario's pickle and a retry's test case: read for the run's lookups, not its own.
      const query = createRunQuery({
        support: support.query,
        steps: gherkinIndexOf(gherkinDocument).steps,
        context: [
          { pickle },
          ...(retried ? [{ testCase: assembledOf(retried).toMessage() }] : []),
        ],
      });
      let testCase = retried;
      const bounds = boundsOf(control);
      const succeeded = (status: TestStepResultStatus) =>
        !shouldCauseFailure(status, { dryRun, strict });
      const crash = (failed: FailedOutcome): ScenarioRun => {
        crashed(query, failed);
        return { success: false, query, willBeRetried: false, testCase };
      };
      let ran: Awaited<ReturnType<typeof runTestCase>>;
      try {
        freeze(gherkinDocument);
        freeze(pickle);
        // Before it's planned, so a scenario that can't be planned is of a run too, which `afterAll` ends. Its
        // contexts are every scenario's, so this one's cancel doesn't fail them.
        const { makeWorlds, ...run } = currentRun({
          ...bounds,
          signal: undefined,
        });
        testCase ??= planned(gherkinDocument, pickle, query);
        // One that fails: no scenario runs.
        const contexts = await run.contexts;
        if (contexts.failure) {
          return crash(contexts.failure);
        }
        ran = await runTestCase({
          gherkinDocument,
          pickle,
          testCase: assembledOf(testCase),
          support,
          dryRun,
          newId,
          attempt,
          moreAttemptsRemaining,
          bounds,
          skipRemainingHooks,
          around,
          query,
          environment,
          makeWorlds: (...given) => makeWorlds(contexts, ...given),
          makeSnippet,
          attaching: (record) => {
            attaching = record;
          },
        });
      } catch (thrown) {
        return crash(failureOf(thrown));
      } finally {
        attaching = undefined;
      }
      if (ran.failed) {
        crashed(query, ran.failed);
      }
      return {
        success: succeeded(ran.status) && !ran.cancelled,
        query,
        willBeRetried: ran.willBeRetried,
        testCase,
      };
    },
  };
};
