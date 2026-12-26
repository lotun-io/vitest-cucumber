// The runtime (`createRuntime`): cucumber's runs, as cucumber's executor runs them (a port of
// 13.3.0's `lib/runtime/executor.ts`). A run is the BeforeAll hooks, one attempt at one scenario
// (`./scenario/testCaseRunner.ts`), or the AfterAll hooks (in reverse); its outcome is a `Run`, its
// messages and real errors in its query (`./results/runQuery.ts`).
//
// - The conventions and settings are the caller's, taken as given: the runtime has none of its own
//   and merges nothing. A call of the support code replaces a setting (`setDefaultTimeout`, the
//   project's `makeWorld`, …).
// - The contexts are made once per runtime, as the BeforeAll hooks, the AfterAll hooks or the first
//   World needs them (`./code/makers.ts`), none in a dry run. One that fails is the error of the first
//   hooks' run and of each scenario, none of which runs, nor any BeforeAll hook; the AfterAll hooks do
//   for each builder whose own was made, or that has no maker (`./code/hooks.ts`).
// - A cancel (`signal`) stops a scenario, or the BeforeAll hooks and the contexts' makers; never the
//   AfterAll hooks: they clean up.
// - A scenario's run that throws (a bug of the runtime's or the host's) fails, as cucumber's does: its
//   `testRunFinished` has the error as its `exception`.
// - The host chooses what runs, in which order and how often, one run at a time: `attach` reads the
//   one running test case.
// No state but each runtime's own. Anywhere.
import {
  type DefinedTestRunHook,
  makeTestPlan,
  type AssembledTestCase as TestCase,
} from "@cucumber/core";
import {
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
  RunHooks,
  RunHooksOptions,
  RunOptions,
  ScenarioControl,
  ScenarioRun,
} from "../types/run.ts";
import type { RuntimeEnvironment } from "../types/runtimeEnvironment.ts";
import type { Definition, SupportCall } from "../types/supportCode.ts";
import { RuntimeError } from "../utils/errors.ts";
import { IdGenerator } from "../utils/idGenerator.ts";
import { defaultRunOptions } from "../utils/runOptions.ts";
import {
  type DefinitionOutcome,
  runDefinition,
  skippedResult,
} from "./code/definition.ts";
import { hookBounds, hookLimit, runHooks } from "./code/hooks.ts";
import { createMakers, type Made, nothingMade } from "./code/makers.ts";
import {
  errorOf,
  type FailedOutcome,
  type RunBounds,
} from "./code/userCode.ts";
import { createClock } from "./results/clock.ts";
import { formatSimpleError } from "./results/formatError.ts";
import { createRunQuery, type RunQuery } from "./results/runQuery.ts";
import { shouldCauseFailure } from "./results/statuses.ts";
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

/** A BeforeAll or AfterAll hook to run. */
interface RunHook {
  /** As the host sees it: its predicate, its around. */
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
}: RuntimeOptions) => {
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
  /** What each function of a run is given: `control`'s limits over the settings', its cancel. */
  const boundsOf = ({
    timeouts,
    signal,
    beforeDefinition,
    onTimeout,
  }: ScenarioControl): RunBounds => ({
    uncaught: environment.uncaught,
    timers: environment.timers,
    timeouts: { ...settings.timeouts, ...timeouts },
    signal,
    beforeDefinition,
    onTimeout,
  });
  const { strict, dryRun, ...run } = {
    ...defaultRunOptions,
    ...options,
  };
  // The runtime's own copy of the world parameters: the context's factory gets it as it is, so
  // what a BeforeAll hook changes on the context's parameters, a World made from the context sees.
  const worldParameters: unknown = structuredClone(run.worldParameters);
  /** The running test case's attachment recorder (its `record`), while one runs. */
  let attaching: RecordAttachment | undefined;
  /**
   * Adds an attachment of the running test case's step or hook to its messages (its ids and time
   * the runtime's: the test case's `record`); none running, cucumber's error. A World's maker gets
   * it (`WorldRun["attach"]`: cucumber's World, its attachment manager's); it changes no result.
   */
  const attach = (attachment: AttachmentBody) => {
    if (!attaching) {
      throw new Error(notAttaching);
    }
    attaching(attachment);
  };
  const { makesWorlds, makeContexts, makeWorlds } = createMakers({
    support,
    settings,
    worldParameters,
    attach,
  });
  /** The run's contexts, made once, as a run first needs them (a dry run's: none). */
  let runContexts: Promise<Made> | undefined;
  const contextsOfRun = (bounds: RunBounds) =>
    (runContexts ??= dryRun
      ? Promise.resolve(nothingMade)
      : makeContexts(bounds));
  /** Whether a run's messages have the context's failure (the later runs' don't say it again). */
  let contextFailureShown = false;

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
    return outcome.failure
      ? outcome
      : {
          result: { ...outcome.result, status: TestStepResultStatus.PASSED },
        };
  };

  /**
   * A crash's `testRunFinished` (a run that couldn't go on): `error` its `exception`, as cucumber's
   * message has it, `failure` the real error behind it.
   */
  const crashed = (query: RunQuery, { error, failure }: FailedOutcome) => {
    query.update(
      {
        testRunFinished: {
          testRunStartedId: "",
          success: false,
          timestamp: clock.timestamp(),
          exception: formatSimpleError(error).exception,
        },
      },
      [failure],
    );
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
    { around, ...control }: RunHooksOptions,
  ): Promise<Run> => {
    const query = createRunQuery({ support: support.query });
    const bounds = hookBounds(kind, boundsOf(control));
    // A context that failed: no BeforeAll hook, and the AfterAll hooks of what was made.
    const contexts = await contextsOfRun(bounds);
    const { failure, unmade } = contexts;
    let success = true;
    let cancelled = false;
    await runHooks(
      kind,
      hooks,
      { dryRun, skipRemainingHooks, unmade, isCancelled: () => cancelled },
      async (hook, skip) => {
        const testRunHookStartedId = newId();
        // Every message's run id: none (main's stream has one run at a time, `""` there too).
        query.update({
          testRunHookStarted: {
            testRunStartedId: "",
            id: testRunHookStartedId,
            hookId: hook.runHook.hook.id,
            timestamp: clock.timestamp(),
          },
        });
        const outcome: DefinitionOutcome = skip
          ? { result: skippedResult() }
          : await callRunHook(hook, contexts, around, bounds);
        query.update(
          {
            testRunHookFinished: {
              testRunHookStartedId,
              result: outcome.result,
              timestamp: clock.timestamp(),
            },
          },
          outcome.failure ? [outcome.failure] : [],
        );
        if (outcome.failure) {
          success = false;
          cancelled ||= Boolean(bounds.signal?.aborted);
        }
        return outcome.result.status;
      },
    );
    if (failure && !contextFailureShown) {
      contextFailureShown = true;
      crashed(query, failure);
      return { success: false, query };
    }
    return { success, query };
  };

  /**
   * `beforeAll` or `afterAll` (`RunHooks`: a predicate and options, or the options alone): runs the
   * `kind` hooks the predicate takes (default: every one), in reverse if `reversed`, each inside the
   * options' `around`, if any.
   */
  const runHooksFrom =
    (
      kind: RunHookInfo["kind"],
      hooks: readonly DefinedTestRunHook[],
      reversed: boolean,
    ): RunHooks =>
    (
      first?: ((hook: RunHookInfo) => boolean) | RunHooksOptions,
      second?: RunHooksOptions,
    ) => {
      const { predicate, options } =
        typeof first === "function"
          ? { predicate: first, options: second }
          : { predicate: () => true, options: first ?? second };
      const taken = runHooksOf(kind, hooks).filter(({ runHook }) =>
        predicate(runHook),
      );
      return runTestRunHooks(
        kind,
        reversed ? taken.reverse() : taken,
        options ?? {},
      );
    };

  return {
    /** The support code's messages (its definitions, hooks, parameter types), before any run's. */
    supportMessages: () => support.query.envelopes(),
    /**
     * Adds an attachment of the running test case's step or hook to its messages (its ids and time
     * the runtime's: the test case's `record`); none running, cucumber's error. What a World's
     * maker gets (`WorldRun["attach"]`), for a host that makes a World another way; it changes no
     * result.
     */
    attach,
    /**
     * Whether `pickle` may start while `inProgress` run: the support code's `setParallelCanAssign`
     * function's answer, read as cucumber reads it (truthy: yes; `undefined` no), else the
     * settings' (always). For a host's scheduler: the runtime never asks it.
     */
    parallelCanAssign: (pickle: Pickle, inProgress: readonly Pickle[]) =>
      Boolean(settings.parallelCanAssign(pickle, inProgress)),
    /**
     * Runs the BeforeAll hooks the predicate takes (cucumber's `runBeforeAllHooks`: a host's
     * coordinator its `"COORDINATOR"` ones, a worker its `"WORKER"` ones; default: every one).
     */
    beforeAll: runHooksFrom(
      "BeforeAll",
      support.library.getAllBeforeAllHooks(),
      false,
    ),
    /** Runs the AfterAll hooks the predicate takes, in reverse (cucumber's `runAfterAllHooks`). */
    afterAll: runHooksFrom(
      "AfterAll",
      support.library.getAllAfterAllHooks(),
      true,
    ),
    /**
     * Runs one attempt of `pickle`, of `document`, as cucumber's test case runner runs an attempt:
     * a retry's test case its previous attempt's (`testCase`, sent with it), else its own,
     * assembled. The options are `RunControl`'s and `ScenarioControl`'s. A World's maker that fails
     * is the attempt's failure (`Query["testRunFailures"]`), of no test step.
     */
    runScenario: async (
      document: GherkinDocument,
      pickle: Pickle,
      {
        attempt = 0,
        moreAttemptsRemaining = false,
        testCase: retried,
        around,
        stepsEnded,
        ...control
      }: ScenarioControl & {
        attempt?: number;
        moreAttemptsRemaining?: boolean;
        testCase?: TestCase;
      } = {},
    ): Promise<ScenarioRun> => {
      // The scenario's Gherkin and a retry's test case: read for the run's lookups, not its own.
      const query = createRunQuery({
        support: support.query,
        context: [
          { gherkinDocument: document },
          { pickle },
          ...(retried ? [{ testCase: retried.toMessage() }] : []),
        ],
      });
      let testCase = retried;
      if (!testCase) {
        const plan = makeTestPlan(
          {
            gherkinDocument: document,
            pickles: [pickle],
            supportCodeLibrary: support.library,
            testRunStartedId: "",
          },
          { newId },
        );
        for (const envelope of plan.toEnvelopes()) {
          query.update(envelope);
        }
        [testCase] = plan.testCases;
      }
      if (!testCase) {
        throw new RuntimeError("no test case for the scenario", {
          kind: "internal",
        });
      }
      const bounds = boundsOf(control);
      const succeeded = (status: TestStepResultStatus) =>
        !shouldCauseFailure(status, { dryRun, strict });
      const crash = (failed: FailedOutcome): ScenarioRun => {
        crashed(query, failed);
        return { success: false, query, willBeRetried: false, testCase };
      };
      let ran: Awaited<ReturnType<typeof runTestCase>>;
      try {
        // The run's contexts, if a World's maker takes one, or a run made them (one that failed: no
        // scenario runs). Every scenario's, so this one's cancel doesn't fail them.
        const contexts =
          makesWorlds || runContexts
            ? await contextsOfRun({ ...bounds, signal: undefined })
            : nothingMade;
        if (contexts.failure) {
          return crash(contexts.failure);
        }
        ran = await runTestCase({
          gherkinDocument: document,
          pickle,
          testCase,
          support,
          dryRun,
          newId,
          attempt,
          moreAttemptsRemaining,
          bounds,
          skipRemainingHooks,
          around,
          stepsEnded: ({ status, failed: world }) =>
            stepsEnded?.({
              success: succeeded(status),
              // A World's failure, on the run's own query once it ended (`crashed`).
              query: world
                ? { ...query, testRunFailures: () => [world.failure] }
                : query,
            }),
          query,
          environment,
          makeWorlds: (within, scenarioTime) =>
            makeWorlds(contexts, within, scenarioTime),
          makeSnippet,
          attaching: (record) => {
            attaching = record;
          },
        });
      } catch (thrown) {
        return crash({ error: errorOf(thrown), failure: { value: thrown } });
      } finally {
        attaching = undefined;
      }
      if (ran.failed) {
        crashed(query, ran.failed);
      }
      return {
        success: succeeded(ran.status),
        query,
        willBeRetried: ran.willBeRetried,
        testCase,
      };
    },
  };
};

/** A runtime (`createRuntime`): its BeforeAll hooks, a scenario's attempt, its AfterAll hooks. */
export type Runtime = ReturnType<typeof createRuntime>;
