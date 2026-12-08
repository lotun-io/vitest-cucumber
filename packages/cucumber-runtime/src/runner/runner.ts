// The runtime: cucumber's runs, as cucumber's executor runs them (a port of 13.3.0's
// `lib/runtime/executor.ts`): a run is the BeforeAll hooks, one scenario (a pickle, as
// `@cucumber/core` makes its test case: `./testCaseRunner.ts`), or the AfterAll hooks (in
// reverse); a dry run as the options say. Its outcome is the runtime's `Run`: its success (cucumber's `shouldCauseFailure`, `./statuses.ts`: a dry
// run never fails, `PENDING` only with `strict`; a hook run, every hook passed), its messages (the
// support code's, the feature's, the run's), each failure's real error on its message
// (`./failures.ts`). A run hook gets cucumber's context, `{ parameters }` (the world parameters
// themselves), as `this` and `context`. A scenario run that throws (e.g. a World's constructor) fails
// as cucumber's run does: its `testRunFinished` has the error as its `exception`. The host chooses
// which scenarios run, in which order, and how often (an attempt each); what it may set is
// `environment` (`../types/runtimeEnvironment.ts`), each setting with a default. No state but each
// runtime's own. Anywhere.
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
import type { DataTables, Run, RunOptions, ScenarioRun } from "../types/run.ts";
import type { RuntimeEnvironment } from "../types/runtimeEnvironment.ts";
import type { Convention, SupportCode } from "../types/supportCode.ts";
import { RuntimeError } from "../utils/errors.ts";
import { defaultRunOptions } from "../utils/runOptions.ts";
import { createClock, noDuration } from "./clock.ts";
import { withFailures } from "./failures.ts";
import { formatSimpleError } from "./formatError.ts";
import { createQuery } from "./query.ts";
import { shouldCauseFailure } from "./statuses.ts";
import { runTestCase } from "./testCaseRunner.ts";
import { errorOf, runUserCode } from "./userCode.ts";

/** What a runtime is made of: its support code, and what may be left to the defaults. */
export interface RuntimeOptions {
  /** The support code (`buildSupportCode`). */
  support: SupportCode;
  /** Cucumber's run options. Default: cucumber's (`defaultRunOptions`). */
  options?: Partial<RunOptions>;
  /** The host's settings (`RuntimeEnvironment`). Default: each one's own. */
  environment?: RuntimeEnvironment;
  /** The messages' ids. Default: random UUIDs. */
  newId?: () => string;
  /** The messages' worker id. Default: none (`""`). */
  workerId?: string;
  /** An undefined step's snippets' syntax: cucumber's, or `@lotun/vitest-cucumber`'s. Default: cucumber's. */
  snippets?: Convention;
  /** Each convention's data table class (`DataTables`). Default: the runtime's `DataTable`. */
  dataTables?: DataTables;
  /**
   * Whether a World's `attach`, `log` and `link` make attachments (cucumber's messages), as
   * cucumber's do; else they make none (`../cucumber/noAttachments.ts`). Default: they do.
   */
  attachments?: boolean;
}

export const createRuntime = ({
  support,
  options,
  environment: host,
  newId = IdGenerator.uuid(),
  workerId = "",
  snippets = "@cucumber",
  dataTables = {},
  attachments = true,
}: RuntimeOptions) => {
  const environment = resolveEnvironment(host);
  const clock = createClock(environment.timers);
  const defaultTimeout = environment.defaultTimeouts.hook;
  const { worldParameters, strict, dryRun } = {
    ...defaultRunOptions,
    ...options,
  };

  /** Runs a BeforeAll or AfterAll hook (cucumber's `runTestRunHook`): whether it didn't fail. */
  const runTestRunHook = async (
    hook: DefinedTestRunHook,
    {
      label,
      emit,
    }: {
      /** `BeforeAll` or `AfterAll` (`RuntimeEnvironment["aroundTestRunHook"]`). */
      label: string;
      emit: (envelope: Envelope) => void;
    },
  ) => {
    const testRunHookStartedId = newId();
    // Every message's run id: none (main's stream has one run at a time, `""` there too).
    emit({
      testRunHookStarted: {
        testRunStartedId: "",
        workerId,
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
      const context = { parameters: worldParameters };
      const call = () =>
        environment.scope.withContext(context, () =>
          runUserCode({
            // Its context, if its code takes it as an argument too (its call's convention).
            args: definition.convention === "@lotun" ? [context] : [],
            thisArg: context,
            fn: definition.code,
            timeout: definition.timeout ?? defaultTimeout,
            uncaught: environment.uncaught,
            timers: environment.timers,
            callback: definition.convention !== "@lotun",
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
    let success = true;
    for (const hook of hooks) {
      if (!(await runTestRunHook(hook, { label, emit }))) {
        success = false;
      }
    }
    return { success, query };
  };

  return {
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
        throw new RuntimeError("no test case for the scenario", {
          kind: "internal",
        });
      }
      let ran: Awaited<ReturnType<typeof runTestCase>>;
      try {
        ran = await runTestCase({
          gherkinDocument: document,
          pickle,
          testCase,
          support,
          worldParameters,
          skip: dryRun,
          newId,
          workerId,
          attempt,
          moreAttemptsRemaining,
          signal,
          emit,
          stepOf: query.stepOf,
          environment,
          snippets,
          dataTables,
          attachments,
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
