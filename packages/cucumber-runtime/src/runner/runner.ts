// The runtime: cucumber's runs, as cucumber's executor runs them (a port of 13.3.0's
// `lib/runtime/executor.ts`): a run is the BeforeAll hooks, one scenario (a pickle, as
// `@cucumber/core` makes its test case: `./testCaseRunner.ts`), or the AfterAll hooks (in
// reverse); a dry run as the options say.
//
// - Its outcome is the runtime's `Run`: its success (cucumber's `shouldCauseFailure`,
//   `./statuses.ts`: a dry run never fails, `PENDING` only with `strict`; a hook run, every hook
//   passed), its messages (the support code's, the feature's, the run's), each failure's real
//   error on its message (`./failures.ts`).
// - The run's context: a `context` call's function's (`SupportCode["makeContext"]`, one per run,
//   shared as the World is), given the runtime's copy of the world parameters (what it changes on
//   them, as a cucumber BeforeAll changes `this.parameters`, every later World's own clone has),
//   made once per runtime as its BeforeAll hooks, AfterAll hooks or first World needs it (run as a
//   hook is: its timeout the hook timeout), else `undefined`. A run hook gets it: cucumber's as
//   `this`, a `"@lotun/vitest-cucumber"` one as its argument (no `this`), either as cucumber's
//   `context` (the scope's); the World's factory gets it too (`./testCaseRunner.ts`). A dry run
//   runs neither factory.
// - If the context fails, the run's hooks don't run (nothing they'd clean up was made): the
//   BeforeAll hooks' run (the first to need it) fails with its error as its `testRunFinished`'s
//   `exception`, a scenario's World can't be made.
// - A scenario run that throws (e.g. a World's constructor) fails as cucumber's run does: its
//   `testRunFinished` has the error as its `exception`.
// - The host chooses which scenarios run, in which order, and how often (an attempt each); what it
//   may set is `environment` (`../types/runtimeEnvironment.ts`), each setting with a default.
// No state but each runtime's own. Anywhere.
import {
  makeTestPlan,
  type DefinedTestRunHook,
  type AssembledTestCase as TestCase,
} from "@cucumber/core";
import {
  IdGenerator,
  TestStepResultStatus,
  type Envelope,
  type GherkinDocument,
  type Pickle,
  type TestStepResult,
} from "@cucumber/messages";
import { resolveEnvironment } from "../environment/resolve.ts";
import type { AttachmentBody, RecordAttachment } from "../types/attachments.ts";
import type { Run, RunOptions, ScenarioRun } from "../types/run.ts";
import type { RuntimeEnvironment } from "../types/runtimeEnvironment.ts";
import type { SupportCall } from "../types/supportCode.ts";
import { RuntimeError } from "../utils/errors.ts";
import { defaultRunOptions } from "../utils/runOptions.ts";
import { createClock, noDuration } from "./clock.ts";
import { withFailures } from "./failures.ts";
import { formatSimpleError } from "./formatError.ts";
import { createQuery } from "./query.ts";
import { shouldCauseFailure } from "./statuses.ts";
import { buildSupportCode } from "./supportCode.ts";
import { notAttaching, runTestCase } from "./testCaseRunner.ts";
import { errorOf, runUserCode, type UserCodeOutcome } from "./userCode.ts";

/** What a runtime is made of: its support code's calls, and what may be left to the defaults. */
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
  /** The messages' ids. Default: random UUIDs. */
  newId?: () => string;
}

export const createRuntime = ({
  calls,
  options,
  environment: host,
  newId = IdGenerator.uuid(),
}: RuntimeOptions) => {
  const environment = resolveEnvironment(host);
  const support = buildSupportCode(calls, {
    newId,
    compileTags: environment.compileTags,
    parameterTypes: environment.parameterTypes,
  });
  const clock = createClock(environment.timers);
  const defaultTimeout = environment.defaultTimeouts.hook;
  const { strict, dryRun, ...run } = {
    ...defaultRunOptions,
    ...options,
  };
  // The runtime's own copy of the world parameters: the context's factory gets it as it is, so
  // what a BeforeAll hook changes on the context's parameters, a World made from the context sees.
  const worldParameters: unknown = structuredClone(run.worldParameters);
  /** The running test case's attachment recorder (its `record`), while one runs. */
  let attaching: RecordAttachment | undefined;

  /** The run's context, made once (`makeContext`'s, else `undefined`), or its failure. */
  let runContext: Promise<UserCodeOutcome> | undefined;
  /** Whether a run's messages have the context's failure (the next runs' hooks then don't run). */
  let contextFailureShown = false;
  const contextOfRun = () => {
    const { makeContext } = support;
    runContext ??=
      makeContext && !dryRun
        ? runUserCode({
            args: [],
            thisArg: undefined,
            fn: () => makeContext({ parameters: worldParameters }),
            timeout: defaultTimeout,
            uncaught: environment.uncaught,
            timers: environment.timers,
            callback: false,
          })
        : Promise.resolve({ result: undefined });
    return runContext;
  };

  /** Runs a BeforeAll or AfterAll hook (cucumber's `runTestRunHook`): whether it didn't fail. */
  const runTestRunHook = async (
    hook: DefinedTestRunHook,
    {
      label,
      emit,
      runContext: madeContext,
    }: {
      /** `BeforeAll` or `AfterAll` (`RuntimeEnvironment["aroundTestRunHook"]`). */
      label: string;
      emit: (envelope: Envelope) => void;
      /** The run's context: its `this`, a `"@lotun/vitest-cucumber"` hook's argument too. */
      runContext: unknown;
    },
  ) => {
    const testRunHookStartedId = newId();
    // Every message's run id: none (main's stream has one run at a time, `""` there too).
    emit({
      testRunHookStarted: {
        testRunStartedId: "",
        id: testRunHookStartedId,
        hookId: hook.id,
        timestamp: clock.timestamp(),
      },
    });
    let result: TestStepResult;
    if (dryRun) {
      result = { duration: noDuration(), status: TestStepResultStatus.SKIPPED };
    } else {
      const definition = support.definitionOf(hook.fn);
      const stop = clock.startStopwatch();
      const call = () =>
        environment.scope.withContext(madeContext, () =>
          runUserCode({
            // The run's context: a `"@lotun/vitest-cucumber"` hook's argument (no `this`),
            // cucumber's `this` (its call's convention).
            args:
              definition.convention === "@lotun/vitest-cucumber"
                ? [madeContext]
                : [],
            thisArg:
              definition.convention === "@lotun/vitest-cucumber"
                ? undefined
                : madeContext,
            fn: definition.code,
            timeout: definition.timeout ?? defaultTimeout,
            uncaught: environment.uncaught,
            timers: environment.timers,
            callback: definition.convention !== "@lotun/vitest-cucumber",
          }),
        );
      const ran = await (environment.aroundTestRunHook
        ? environment.aroundTestRunHook(label, call)
        : call());
      const duration = stop();
      if (ran.failure) {
        result = withFailures(
          {
            duration,
            status: TestStepResultStatus.FAILED,
            ...formatSimpleError(ran.error),
          },
          [ran.failure.value],
        );
      } else {
        result = { duration, status: TestStepResultStatus.PASSED };
      }
    }
    emit({
      testRunHookFinished: {
        testRunHookStartedId,
        result,
        timestamp: clock.timestamp(),
      },
    });
    return result.status !== TestStepResultStatus.FAILED;
  };

  /**
   * A run's messages, on the support code's (`support.query`; failures on them: `./failures.ts`), its
   * `context` read for its lookups, not its own (a scenario's Gherkin, a retry's test case).
   */
  const startRun = (context: readonly Envelope[] = []) => {
    const query = createQuery([], { support: support.query, context });
    return { query, emit: query.update };
  };

  /** Runs the BeforeAll hooks, or the AfterAll hooks in reverse (`label`: which). */
  const runTestRunHooks = async (
    label: string,
    hooks: readonly DefinedTestRunHook[],
  ): Promise<Run> => {
    const { query, emit } = startRun();
    const made = await contextOfRun();
    if (made.failure) {
      if (contextFailureShown) {
        return { success: true, query };
      }
      contextFailureShown = true;
      emit({
        testRunFinished: withFailures(
          {
            testRunStartedId: "",
            success: false,
            timestamp: clock.timestamp(),
            exception: formatSimpleError(made.error).exception,
          },
          [made.failure.value],
        ),
      });
      return { success: false, query };
    }
    let success = true;
    for (const hook of hooks) {
      if (
        !(await runTestRunHook(hook, { label, emit, runContext: made.result }))
      ) {
        success = false;
      }
    }
    return { success, query };
  };

  return {
    /** The support code's messages (its definitions, hooks, parameter types), before any run's. */
    supportMessages: () => support.query.envelopes(),
    /**
     * Adds an attachment of the running test case's step or hook to its messages (its ids and time
     * the runtime's: the test case's `record`); none running, cucumber's error. For whoever makes
     * the World to give its `attach`, `log` and `link` (the compatibility kit: cucumber's
     * attachment manager); it changes no result.
     */
    attach: (attachment: AttachmentBody) => {
      if (!attaching) {
        throw new Error(notAttaching);
      }
      attaching(attachment);
    },
    /** Runs the BeforeAll hooks. */
    beforeAll: () =>
      runTestRunHooks("BeforeAll", support.library.getAllBeforeAllHooks()),
    /** Runs the AfterAll hooks, in reverse. */
    afterAll: () =>
      runTestRunHooks(
        "AfterAll",
        [...support.library.getAllAfterAllHooks()].reverse(),
      ),
    /**
     * Runs one attempt of `pickle`, of `document`, as cucumber's test case runner runs an attempt:
     * a retry's test case its previous attempt's (`testCase`, sent with it), else its own, assembled.
     * `signal` aborts it: the Before hook, BeforeStep hook or step running then, or the next one,
     * fails with its reason at once, as on its timeout (its code left running), and the attempt
     * goes on as after any failure, its After and AfterStep hooks run (`./testCaseRunner.ts`).
     */
    runScenario: async (
      document: GherkinDocument,
      pickle: Pickle,
      {
        attempt = 0,
        moreAttemptsRemaining = false,
        testCase: retried,
        signal,
      }: {
        attempt?: number;
        moreAttemptsRemaining?: boolean;
        testCase?: TestCase;
        signal?: AbortSignal;
      } = {},
    ): Promise<ScenarioRun> => {
      const { query, emit } = startRun([
        { gherkinDocument: document },
        { pickle },
        ...(retried ? [{ testCase: retried.toMessage() }] : []),
      ]);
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
        plan.toEnvelopes().forEach(emit);
        [testCase] = plan.testCases;
      }
      if (!testCase) {
        throw new RuntimeError("no test case for the scenario");
      }
      let ran: Awaited<ReturnType<typeof runTestCase>>;
      try {
        // The run's context, if the World's factory takes it (its failure the World's).
        const made = support.makeWorld ? await contextOfRun() : undefined;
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
          emit,
          stepOf: query.stepOf,
          environment,
          runContext: made?.result,
          attaching: (record) => {
            attaching = record;
          },
        });
      } catch (crash) {
        emit({
          testRunFinished: withFailures(
            {
              testRunStartedId: "",
              success: false,
              timestamp: clock.timestamp(),
              exception: formatSimpleError(errorOf(crash)).exception,
            },
            [crash],
          ),
        });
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
