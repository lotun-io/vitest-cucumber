// The runtime: cucumber's runs, as cucumber's executor runs them (a port of 13.3.0's
// `lib/runtime/executor.ts`): a run is the BeforeAll hooks, one scenario (a pickle, as
// `@cucumber/core` makes its test case: `./testCaseRunner.ts`), or the AfterAll hooks (in
// reverse); a dry run as the options say.
//
// - Its outcome is the runtime's `Run`: its success (cucumber's `shouldCauseFailure`,
//   `./statuses.ts`: a dry run never fails, `PENDING` only with `strict`; a hook run, every hook
//   passed), its messages (the support code's, the feature's, the run's), each failure's real
//   error on the query's record of its result (`./runQuery.ts`: never on the message).
// - Its conventions and its settings are the caller's (`conventions`, `settings`: a preset's,
//   `createPreset`, as they are or changed), taken as given: the runtime has no convention, no
//   setting and no default of its own, and merges nothing. A call is read and its code called by
//   the rules of the convention it names (`./conventions.ts`); a run starts with `settings`, each
//   replaced by its settings call's, the last one's (`SupportCode["settings"]`).
// - The run's context: the settings' `makeContext`'s (one per run, shared as the World is), given
//   the runtime's copy of the world parameters (what it changes on them, as a cucumber BeforeAll
//   changes `this.parameters`, every later World's own clone has),
//   made once per runtime as its BeforeAll hooks, AfterAll hooks or first World needs it (run as a
//   hook is: its timeout the hook timeout), else `undefined`. A run hook gets it: cucumber's as
//   `this`, a `"@lotun/vitest-cucumber"` one as its argument (no `this`), either as cucumber's
//   `context` (the scope's); the World's maker gets it too, with the world parameters and the
//   runtime's `attach` (`WorldRun`, `./testCaseRunner.ts`). A dry run runs neither maker.
// - If the context fails, the run's hooks don't run (nothing they'd clean up was made): the
//   BeforeAll hooks' run (the first to need it) fails with its error as its `testRunFinished`'s
//   `exception`, a scenario's World can't be made.
// - A scenario run that throws (e.g. a World's constructor) fails as cucumber's run does: its
//   `testRunFinished` has the error as its `exception`.
// - The host chooses which run hooks run (`beforeAll` and `afterAll` take a predicate, as cucumber's
//   executor does: its hooks' `on`, `"WORKER"` or `"COORDINATOR"`, which a run takes only where
//   its settings say it has a coordinator), what each run's code runs inside (an around of each
//   kind: `beforeAll`'s and `afterAll`'s `aroundRunHook`, `runScenario`'s `aroundStep`,
//   `aroundCaseHook`, `aroundStepHook`; `./around.ts`), which scenarios run, in which order, and how often
//   (an attempt each: `parallelCanAssign` answers for the support code's `setParallelCanAssign`);
//   what it may set is `environment` (`../types/runtimeEnvironment.ts`), each setting with a
//   default.
// - What's running is the host's to ask (`currentDefinition`, from its start until its outcome
//   settles: a step or hook, as its around is told it; a parameter type's transformer making a
//   step's argument; the settings' World or context maker, with its settings call's place), for a
//   host reacting to its own timeout or abort. Every call into code of the support's or the
//   settings' marks itself (`running`), so a host's timeout finds what it waited for. One run at a
//   time, as `attach` reads the one running test case.
// No state but each runtime's own. Anywhere.
import {
  makeTestPlan,
  type DefinedTestRunHook,
  type AssembledTestCase as TestCase,
} from "@cucumber/core";
import {
  IdGenerator,
  TestStepResultStatus,
  type GherkinDocument,
  type Pickle,
  type TestStepResult,
} from "@cucumber/messages";

import { resolveEnvironment } from "../environment/resolve.ts";
import type {
  Around,
  CaseHookInfo,
  CurrentDefinition,
  RunHookInfo,
  SettingInfo,
  StepHookInfo,
  StepInfo,
} from "../types/around.ts";
import type { AttachmentBody, RecordAttachment } from "../types/attachments.ts";
import type { Conventions, Settings } from "../types/convention.ts";
import type {
  Run,
  RunHooks,
  RunHooksOptions,
  RunOptions,
  ScenarioRun,
} from "../types/run.ts";
import type { RuntimeEnvironment } from "../types/runtimeEnvironment.ts";
import type { SupportCall } from "../types/supportCode.ts";
import { RuntimeError } from "../utils/errors.ts";
import { defaultRunOptions } from "../utils/runOptions.ts";
import { runAround } from "./around.ts";
import { createClock, noDuration } from "./clock.ts";
import { conventionRules } from "./conventions.ts";
import { formatSimpleError } from "./formatError.ts";
import { createRunQuery, type RunQuery } from "./runQuery.ts";
import { shouldCauseFailure } from "./statuses.ts";
import { buildSupportCode } from "./supportCode.ts";
import { notAttaching, runTestCase } from "./testCaseRunner.ts";
import {
  errorOf,
  failed,
  runUserCode,
  type UserCodeOutcome,
} from "./userCode.ts";

/**
 * What a runtime is made of: its support code's calls, the conventions they're read and called by,
 * the settings a run starts with, and what may be left to the defaults.
 */
export interface RuntimeOptions {
  /**
   * The support code's calls (`Given`, `Before`, … as plain data), built into its library as the
   * runtime is made (`./supportCode.ts`: a definition's error is a `DefinitionError`, thrown here).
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
   * spread or not, each replaced by its settings call's, the last one's.
   */
  settings: Settings;
  /** The messages' ids. Default: random UUIDs. */
  newId?: () => string;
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
  /** The default timeouts, as the runner reads one (negative, none). */
  const { defaultTimeouts } = settings;
  const clock = createClock(environment.timers);
  const defaultTimeout = defaultTimeouts.hook;
  const { strict, dryRun, ...run } = {
    ...defaultRunOptions,
    ...options,
  };
  // The runtime's own copy of the world parameters: the context's factory gets it as it is, so
  // what a BeforeAll hook changes on the context's parameters, a World made from the context sees.
  const worldParameters: unknown = structuredClone(run.worldParameters);
  /** The running test case's attachment recorder (its `record`), while one runs. */
  let attaching: RecordAttachment | undefined;
  /** The code running (`currentDefinition`), while some runs. */
  let current: CurrentDefinition | undefined;
  /**
   * Tells which code runs, from its start, `undefined` once its outcome settled: every call into
   * code of the support's or the settings' (a step's, a hook's, a transformer's, a maker's) marks
   * itself so.
   */
  const running = (definition: CurrentDefinition | undefined) => {
    current = definition;
  };
  /** A settings maker as it runs: its settings call's place, if a call made it. */
  const settingInfo = (kind: SettingInfo["kind"]): SettingInfo => {
    const sourceReference =
      support.places[kind === "World" ? "makeWorld" : "makeContext"];
    return { kind, ...(sourceReference && { sourceReference }) };
  };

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
  /**
   * The World's maker, given the run's context: the settings', with the world parameters and
   * `attach`, running (`SettingInfo`) until the World is made.
   */
  const { makeWorld: worldOf } = settings;
  const makeWorld = worldOf
    ? async (context: unknown) => {
        running(settingInfo("World"));
        try {
          return await worldOf(context, {
            parameters: worldParameters,
            attach,
          });
        } finally {
          running(undefined);
        }
      }
    : undefined;

  /** The run's context, made once (`makeContext`'s, else `undefined`), or its failure. */
  let runContext: Promise<UserCodeOutcome> | undefined;
  /** Whether a run's messages have the context's failure (the next runs' hooks then don't run). */
  let contextFailureShown = false;
  /** The settings' context maker run, running (`SettingInfo`) until its outcome settles. */
  const makeRunContext = (
    makeContext: NonNullable<Settings["makeContext"]>,
  ) => {
    running(settingInfo("Context"));
    return runUserCode({
      args: [],
      thisArg: undefined,
      fn: () => makeContext({ parameters: worldParameters }),
      timeout: defaultTimeout,
      uncaught: environment.uncaught,
      timers: environment.timers,
      callback: false,
    }).finally(() => {
      running(undefined);
    });
  };
  const contextOfRun = () => {
    const { makeContext } = settings;
    runContext ??=
      makeContext && !dryRun
        ? makeRunContext(makeContext)
        : Promise.resolve({ result: undefined });
    return runContext;
  };

  /**
   * Runs a BeforeAll or AfterAll hook (cucumber's `runTestRunHook`), inside the host's
   * `aroundRunHook` if it gave one (`./around.ts`): whether it didn't fail.
   */
  const runTestRunHook = async (
    hook: DefinedTestRunHook,
    {
      runHook,
      aroundRunHook,
      query,
      runContext: madeContext,
    }: {
      /** The hook as the host sees it (`RunHookInfo`): what its around is told. */
      runHook: RunHookInfo;
      aroundRunHook: RunHooksOptions["aroundRunHook"];
      /** The run's query, which its messages go to. */
      query: RunQuery;
      /** The run's context, which the hook's code gets (its convention's way). */
      runContext: unknown;
    },
  ) => {
    const testRunHookStartedId = newId();
    // Every message's run id: none (main's stream has one run at a time, `""` there too).
    query.update({
      testRunHookStarted: {
        testRunStartedId: "",
        id: testRunHookStartedId,
        hookId: hook.id,
        timestamp: clock.timestamp(),
      },
    });
    let result: TestStepResult;
    let failures: unknown[] = [];
    if (dryRun) {
      result = { duration: noDuration(), status: TestStepResultStatus.SKIPPED };
    } else {
      const definition = support.definitionOf(hook.fn);
      // The run's context given as its call's convention has it (an argument, or `this`).
      const { rules } = definition;
      /** The code's duration (not its around's), once it ran. */
      let duration = noDuration();
      const call = () => {
        const stop = clock.startStopwatch();
        return environment.scope
          .withContext(madeContext, () =>
            runUserCode({
              ...rules.runHookCall(madeContext),
              fn: definition.code,
              timeout: definition.timeout ?? defaultTimeout,
              uncaught: environment.uncaught,
              timers: environment.timers,
              callback: rules.callback,
            }),
          )
          .then((outcome) => {
            duration = stop();
            return outcome;
          });
      };
      running(runHook);
      let ran: UserCodeOutcome;
      try {
        ran = await runAround<RunHookInfo, UserCodeOutcome>(
          { around: aroundRunHook, name: "aroundRunHook", info: runHook },
          call,
          failed,
        );
      } finally {
        running(undefined);
      }
      if (ran.failure) {
        result = {
          duration,
          status: TestStepResultStatus.FAILED,
          ...formatSimpleError(ran.error),
        };
        failures = [ran.failure.value];
      } else {
        result = { duration, status: TestStepResultStatus.PASSED };
      }
    }
    query.update(
      {
        testRunHookFinished: {
          testRunHookStartedId,
          result,
          timestamp: clock.timestamp(),
        },
      },
      failures,
    );
    return result.status !== TestStepResultStatus.FAILED;
  };

  /**
   * A crash's `testRunFinished` (a run that couldn't go on): `error` its `exception`, as cucumber's
   * message has it, `failure` the real error behind it.
   */
  const crashed = (
    query: RunQuery,
    { error, failure }: { error: Error | string; failure: unknown },
  ) => {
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

  /** Each of `hooks` of `kind` as the host sees it (`RunHookInfo`): its predicate, its around. */
  const runHooksOf = (
    kind: RunHookInfo["kind"],
    hooks: readonly DefinedTestRunHook[],
  ) =>
    hooks.map((hook) => {
      const message = support.query.hook(hook.id);
      if (!message) {
        throw new RuntimeError("a run hook without its message");
      }
      const runHook: RunHookInfo = {
        kind,
        name: hook.name,
        on: support.definitionOf(hook.fn).on ?? "WORKER",
        hook: message,
      };
      return { hook, runHook };
    });

  /** Runs the BeforeAll hooks, or the AfterAll hooks (`hooks` in the order they run). */
  const runTestRunHooks = async (
    hooks: readonly { hook: DefinedTestRunHook; runHook: RunHookInfo }[],
    { aroundRunHook }: RunHooksOptions,
  ): Promise<Run> => {
    const query = createRunQuery({ support: support.query });
    const made = await contextOfRun();
    if (made.failure) {
      if (contextFailureShown) {
        return { success: true, query };
      }
      contextFailureShown = true;
      crashed(query, { error: made.error, failure: made.failure.value });
      return { success: false, query };
    }
    let success = true;
    for (const { hook, runHook } of hooks) {
      if (
        !(await runTestRunHook(hook, {
          runHook,
          aroundRunHook,
          query,
          runContext: made.result,
        }))
      ) {
        success = false;
      }
    }
    return { success, query };
  };

  /**
   * `beforeAll` or `afterAll` (`RunHooks`: a predicate and options, or the options alone): runs the
   * `kind` hooks the predicate takes (default: every one), in reverse if `reversed`, each inside the
   * options' `aroundRunHook`, if any.
   */
  const runHooks =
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
      return runTestRunHooks(reversed ? taken.reverse() : taken, options ?? {});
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
     * The code running, from its start until its outcome settles (a timed-out one's too, until its
     * timeout's failure is read); else `undefined`: a step or hook, as its around is told it (its
     * `kind`, its definition's message, a step's or step hook's pickle step); a parameter type's
     * transformer making a step's argument (`ParameterTypeInfo`); the World's or the context's
     * maker (`SettingInfo`). For a host's own timeout or abort: where its scenario or hook run was.
     */
    currentDefinition: (): CurrentDefinition | undefined => current,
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
    beforeAll: runHooks(
      "BeforeAll",
      support.library.getAllBeforeAllHooks(),
      false,
    ),
    /** Runs the AfterAll hooks the predicate takes, in reverse (cucumber's `runAfterAllHooks`). */
    afterAll: runHooks("AfterAll", support.library.getAllAfterAllHooks(), true),
    /**
     * Runs one attempt of `pickle`, of `document`, as cucumber's test case runner runs an attempt:
     * a retry's test case its previous attempt's (`testCase`, sent with it), else its own, assembled.
     * `signal` aborts it: the Before hook, BeforeStep hook or step running then, or the next one,
     * fails with its reason at once, as on its timeout (its code left running), and the attempt
     * goes on as after any failure, its After and AfterStep hooks run (`./testCaseRunner.ts`).
     * Each step's, case hook's and step hook's code runs inside the host's around of its kind, if
     * it gave one (`../types/around.ts`).
     */
    runScenario: async (
      document: GherkinDocument,
      pickle: Pickle,
      {
        attempt = 0,
        moreAttemptsRemaining = false,
        testCase: retried,
        signal,
        aroundStep,
        aroundCaseHook,
        aroundStepHook,
      }: {
        attempt?: number;
        moreAttemptsRemaining?: boolean;
        testCase?: TestCase;
        signal?: AbortSignal;
        /** Runs each Gherkin step's code inside the host's own. */
        aroundStep?: Around<StepInfo>;
        /** Runs each Before or After hook's code inside the host's own. */
        aroundCaseHook?: Around<CaseHookInfo>;
        /** Runs each BeforeStep or AfterStep hook's code inside the host's own. */
        aroundStepHook?: Around<StepHookInfo>;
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
        throw new RuntimeError("no test case for the scenario");
      }
      let ran: Awaited<ReturnType<typeof runTestCase>>;
      try {
        // The run's context, if the World's factory takes it (its failure the World's).
        const made = makeWorld ? await contextOfRun() : undefined;
        if (made?.failure) {
          throw made.failure.value;
        }
        ran = await runTestCase({
          gherkinDocument: document,
          pickle,
          testCase,
          support,
          skip: dryRun,
          newId,
          attempt,
          moreAttemptsRemaining,
          signal,
          aroundStep,
          aroundCaseHook,
          aroundStepHook,
          query,
          environment,
          defaultTimeout: defaultTimeouts.test,
          makeWorld,
          makeSnippet,
          runContext: made?.result,
          attaching: (record) => {
            attaching = record;
          },
          running,
        });
      } catch (crash) {
        crashed(query, { error: errorOf(crash), failure: crash });
        return { success: false, query, willBeRetried: false, testCase };
      } finally {
        attaching = undefined;
      }
      return {
        success: !shouldCauseFailure(ran.status, { dryRun, strict }),
        query,
        willBeRetried: ran.willBeRetried,
        testCase,
      };
    },
  };
};

/** A runtime (`createRuntime`): its BeforeAll hooks, a scenario's attempt, its AfterAll hooks. */
export type Runtime = ReturnType<typeof createRuntime>;
