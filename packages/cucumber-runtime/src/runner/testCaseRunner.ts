// One test case, run as cucumber's test case runner runs one attempt (a port of 13.3.0's
// `lib/runtime/test_case_runner.ts`, with its `step_runner.ts`): a World per test case, then each
// test step in order with its messages (`testStepStarted`, `testStepFinished`).
//
// - Flow: once a result isn't `PASSED`, later steps are skipped and Before hooks too, After hooks
//   still run (they get the worst result so far). A step runs between the `BeforeStep` hooks that
//   apply (by tags) and the `AfterStep` hooks (in reverse), unless a BeforeStep hook failed.
// - A hook's `result` (an After hook's, an AfterStep hook's) is a copy of its own. Cucumber hands
//   over the recorded result itself, so a hook that writes to it changes the run's verdict but not
//   what was already reported (and in parallel runs not even the reports), which its maintainers
//   don't support (cucumber-js#1724: "rewrite history doesn't seem workable"). Here a hook reads
//   it, and shares what it needs through the World.
// - A definition's arguments: cucumber's parameters (a step: its arguments' values, then its data
//   table and doc string; a hook: its hook parameter), given to its code as its call's convention
//   has it (`ConventionRules`: its arguments, its `this`, whether its arity is checked, a step's
//   data, the callback form; its data table and doc string by its `stepData`).
// - The World: the run's settings' (`./runner.ts`: a `makeWorld` or `setWorldConstructor` call's,
//   else the settings it starts with), given the run's context (awaited, not in a dry run:
//   `undefined` there), else none, `undefined`. Its attachments: the test case's `record`, which
//   emits an attachment while a step or hook runs, is the runtime's `attach` while the test case
//   runs (`TestCaseRun["attaching"]`: whoever makes the World gives it to its `attach`).
// - An attempt is the host's (its number and whether more remain), its `willBeRetried` cucumber's
//   (a host's retries stop when it's false).
// - An undefined step's suggestion is cucumber's (`./suggestion.ts`).
// - The host's abort (`signal`) fails the Before hook, BeforeStep hook or step that's running, or
//   the next one, as its timeout would (`./userCode.ts`), so cucumber's flow goes on as after any
//   failure: later steps and Before hooks skipped, After and AfterStep hooks run (never aborted:
//   what cleans up still runs, as after cucumber's timeout).
// - The host's arounds (`runScenario`'s `aroundStep`, `aroundCaseHook`, `aroundStepHook`): each
//   definition's code of its kind runs inside it, told what it runs (`../types/around.ts`), the
//   code's outcome the result whatever the around does (`./around.ts`).
// - What runs is the runtime's to tell (`TestCaseRun["running"]`, `currentDefinition`): each
//   definition from its start until its outcome settles; while a step's arguments are made, the
//   first of its parameter types' transformers not settled yet (`ParameterTypeInfo`), then the
//   step again, before its own code.
// Anywhere.
import type { AssembledTestCase, AssembledTestStep } from "@cucumber/core";
import type { Argument } from "@cucumber/cucumber-expressions";
import {
  getWorstTestStepResult,
  TestStepResultStatus,
  TimeConversion,
  type GherkinDocument,
  type Pickle,
  type PickleStep,
  type TestStepResult,
} from "@cucumber/messages";
import type {
  Around,
  CaseHookInfo,
  CurrentDefinition,
  ParameterTypeInfo,
  StepHookInfo,
  StepInfo,
} from "../types/around.ts";
import type { RecordAttachment } from "../types/attachments.ts";
import type { Invocation, MakeSnippet } from "../types/convention.ts";
import type {
  ResolvedEnvironment,
  Timers,
  Uncaught,
} from "../types/runtimeEnvironment.ts";
import type {
  Definition,
  StepHook,
  SupportCode,
} from "../types/supportCode.ts";
import { RuntimeError } from "../utils/errors.ts";
import { runAround, type AroundOf } from "./around.ts";
import { createClock, noDuration, type Clock } from "./clock.ts";
import { formatSimpleError } from "./formatError.ts";
import type { RunQuery } from "./runQuery.ts";
import { makeSuggestion } from "./suggestion.ts";
import {
  abortedOutcome,
  errorOf,
  failed,
  runUserCode,
  type UserCodeOutcome,
} from "./userCode.ts";

/** Cucumber's error for an attachment with no step or hook running. */
export const notAttaching =
  "Cannot attach when a step/hook is not running. Ensure your step/hook waits for the attach to finish.";

interface TestCaseRun {
  gherkinDocument: GherkinDocument;
  pickle: Pickle;
  testCase: AssembledTestCase;
  support: SupportCode;
  /** A dry run: no hook runs, a defined step is skipped. */
  skip: boolean;
  newId: () => string;
  /** Its attempt, Vitest's, and whether more remain (cucumber's `willBeRetried`). */
  attempt: number;
  moreAttemptsRemaining: boolean;
  /** The host's abort, if it has one (`runScenario`'s `signal`). */
  signal: AbortSignal | undefined;
  /**
   * The run's query, which its messages go to (each result's failures with it); its lookups, what
   * an around is told (a pickle step's Gherkin step, its keyword; a step definition; a hook).
   */
  query: RunQuery;
  /** The host's arounds of this run (`runScenario`'s), if any. */
  aroundStep: Around<StepInfo> | undefined;
  aroundCaseHook: Around<CaseHookInfo> | undefined;
  aroundStepHook: Around<StepHookInfo> | undefined;
  /** The host's settings, with the defaults (`../types/runtimeEnvironment.ts`). */
  environment: ResolvedEnvironment;
  /** An undefined step's snippet (the run's settings': `createRuntime`'s `settings`). */
  makeSnippet: MakeSnippet;
  /** A step's or case hook's timeout without its own (the run's settings', negative none). */
  defaultTimeout: number;
  /** Makes the World of the run's context (the run's settings', `./runner.ts`), if there's one. */
  makeWorld: ((context: unknown) => unknown) | undefined;
  /** The run's context, which the World's factory gets (`./runner.ts`). */
  runContext: unknown;
  /** Makes `record` the runtime's `attach` while this test case runs (`./runner.ts`). */
  attaching(record: RecordAttachment): void;
  /** Tells the runtime which code runs, `undefined` once its outcome settled (`./runner.ts`). */
  running(definition: CurrentDefinition | undefined): void;
}

/** A hook's invocation: its hook parameter; 0 or 1 arguments, or 2 with a callback. */
const hookInvocation = (hookParameter: object): Invocation => ({
  parameters: [hookParameter],
  lengths: [0, 1],
});

const skipped = (): TestStepResult => ({
  status: TestStepResultStatus.SKIPPED,
  duration: noDuration(),
});

/** A definition to run: its code's arguments (`invocationOf`), its World, its timeout's default. */
interface DefinitionCall {
  definition: Definition;
  invocationOf: () => Invocation | Promise<Invocation>;
  world: unknown;
  defaultTimeout: number;
  uncaught: Uncaught;
  timers: Timers;
  clock: Clock;
  /** Its run's abort, for a definition it applies to (`./userCode.ts`). */
  signal: AbortSignal | undefined;
}

/** Calls a definition's code with its arguments: what it did (`./userCode.ts`). */
const callDefinition = async ({
  definition,
  invocationOf,
  world,
  defaultTimeout,
  uncaught,
  timers,
  signal,
}: DefinitionCall): Promise<UserCodeOutcome> => {
  // Aborted: not even its arguments made (a parameter type's transformer is user code too).
  const aborted = abortedOutcome(signal);
  if (aborted) {
    return aborted;
  }
  let invocation: Invocation;
  try {
    invocation = await invocationOf();
  } catch (thrown) {
    // Whatever a parameter type's transformer throws fails the step, `null` and `undefined` too (as
    // their text, as the step's own code throwing them: cucumber's check reads them as no error).
    return { error: errorOf(thrown), failure: { value: thrown } };
  }
  // Its arguments and its `this`, its convention's.
  const { rules } = definition;
  const { args, thisArg, invalid } = rules.call(
    definition.code,
    invocation,
    world,
  );
  if (invalid !== undefined) {
    // Cucumber's message is text; the test's error, an Error of it.
    return { error: invalid, failure: { value: new Error(invalid) } };
  }
  return runUserCode({
    args,
    thisArg,
    fn: definition.code,
    timeout: definition.timeout ?? defaultTimeout,
    uncaught,
    timers,
    signal,
    callback: rules.callback,
  });
};

/** A definition run: its result, and, failed, its error (cucumber's) with the real failure. */
type DefinitionOutcome =
  | { result: TestStepResult; failure?: undefined }
  | {
      result: TestStepResult;
      error: Error | string;
      failure: { value: unknown };
    };

/** Runs a definition (cucumber's step runner): its result, and its error if it failed. */
const runDefinition = async (
  call: DefinitionCall,
): Promise<DefinitionOutcome> => {
  const stop = call.clock.startStopwatch();
  const ran = await callDefinition(call);
  const duration = stop();
  if (ran.failure) {
    return {
      result: {
        duration,
        status: TestStepResultStatus.FAILED,
        ...formatSimpleError(ran.error),
      },
      ...ran,
    };
  }
  return {
    result: {
      duration,
      status:
        ran.result === "skipped"
          ? TestStepResultStatus.SKIPPED
          : ran.result === "pending"
            ? TestStepResultStatus.PENDING
            : TestStepResultStatus.PASSED,
    },
  };
};

/**
 * A definition's failed outcome of a host's failure `value` (its around's, `./around.ts`): the
 * code's duration, if it ran.
 */
const failedDefinition = (
  value: unknown,
  ran: DefinitionOutcome | undefined,
): DefinitionOutcome => {
  const { error } = failed(value);
  return {
    result: {
      duration: ran?.result.duration ?? noDuration(),
      status: TestStepResultStatus.FAILED,
      ...formatSimpleError(error),
    },
    error,
    failure: { value },
  };
};

/** Runs `run`'s test case (one attempt): its worst result's status, and whether it's retried. */
export const runTestCase = async (
  run: TestCaseRun,
): Promise<{ status: TestStepResultStatus; willBeRetried: boolean }> => {
  const {
    gherkinDocument,
    pickle,
    testCase,
    support,
    skip,
    newId,
    query,
    environment,
    signal,
    runContext,
    defaultTimeout,
    makeWorld,
  } = run;
  const clock = createClock(environment.timers);
  const testCaseStartedId = newId();
  let currentTestStepId: string | undefined;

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
  run.attaching(record);
  // The settings' World (given the run's context, awaited), else none.
  const world = makeWorld && !skip ? await makeWorld(runContext) : undefined;

  const testStepResults: TestStepResult[] = [];
  const worstResult = (): TestStepResult =>
    testStepResults.length === 0
      ? {
          status: skip
            ? TestStepResultStatus.SKIPPED
            : TestStepResultStatus.PASSED,
          duration: noDuration(),
        }
      : getWorstTestStepResult(testStepResults);
  const isSkippingSteps = () =>
    worstResult().status !== TestStepResultStatus.PASSED;
  const isExplicitlySkipped = () =>
    !skip && worstResult().status === TestStepResultStatus.SKIPPED;

  /** The running test step's failures (its definitions' real errors: the run query's, `Finished`). */
  let failures: unknown[] = [];

  /**
   * Runs one of the test case's definitions, keeping its failure with the running test step's,
   * inside the host's `around` of its kind (`./around.ts`); `abortable` (a Before hook's, a
   * BeforeStep hook's, a step's) with the host's abort.
   */
  const invoke = async <Info extends CurrentDefinition>(
    definition: Definition,
    invocationOf: DefinitionCall["invocationOf"],
    { around, abortable }: { around: AroundOf<Info>; abortable: boolean },
  ) => {
    // Cucumber's `world` is the test case's while its definitions run (their arguments' too).
    const call = () =>
      environment.scope.withWorld(world, () =>
        runDefinition({
          definition,
          invocationOf,
          world,
          defaultTimeout,
          uncaught: environment.uncaught,
          timers: environment.timers,
          clock,
          signal: abortable ? signal : undefined,
        }),
      );
    run.running(around.info);
    let outcome: Awaited<ReturnType<typeof call>>;
    try {
      outcome = await runAround(around, call, failedDefinition);
    } finally {
      run.running(undefined);
    }
    if (outcome.failure) {
      failures.push(outcome.failure.value);
    }
    return outcome;
  };

  /** The step hooks that apply to the pickle (by its tags), in cucumber's order. */
  const tagNames = pickle.tags.map(({ name }) => name);
  const applying = (hooks: readonly StepHook[]) =>
    hooks.filter(({ tags }) => !tags || tags.evaluate(tagNames));
  const beforeStepHooks = applying(support.beforeStepHooks);
  const afterStepHooks = applying([...support.afterStepHooks].reverse());

  /** A result as a hook gets it: a copy of its own, nothing the hook writes reaching the run. */
  const resultForHook = (result: TestStepResult | undefined) =>
    result && structuredClone(result);

  /**
   * Runs a step's BeforeStep hooks (`abortable`) or AfterStep hooks (with its result, if it ran;
   * never aborted).
   */
  const runStepHooks = async (
    testStepId: string,
    kind: StepHookInfo["kind"],
    hooks: readonly StepHook[],
    pickleStep: PickleStep,
    {
      abortable,
      stepResult,
    }: {
      abortable: boolean;
      stepResult?: { result: TestStepResult; error?: unknown } | undefined;
    },
  ) => {
    const hookParameter = {
      gherkinDocument,
      pickle,
      pickleStep,
      testCaseStartedId,
      testStepId,
      result: stepResult?.result,
      error: stepResult?.error,
    };
    const results: TestStepResult[] = [];
    for (const hook of hooks) {
      const { result } = await invoke(
        hook,
        () =>
          hookInvocation({
            ...hookParameter,
            result: resultForHook(hookParameter.result),
          }),
        {
          abortable,
          around: {
            around: run.aroundStepHook,
            name: "aroundStepHook",
            info: {
              kind,
              ...(hook.tagExpression !== undefined && {
                tagExpression: hook.tagExpression,
              }),
              sourceReference: hook.sourceReference,
              pickleStep,
              pickle,
              testStepId,
              testCaseStartedId,
            },
          },
        },
      );
      results.push(result);
    }
    return results;
  };

  /**
   * A step's arguments, its parameter types' transformers' values, all started at once, as
   * cucumber makes them (`Promise.all`; each given the World as `this`). The first not settled yet
   * runs (`ParameterTypeInfo`: what a host's timeout waited for), then the step again, before its
   * own code.
   */
  const argumentsOf = async (
    args: readonly Argument[],
    step: StepInfo,
  ): Promise<unknown[]> => {
    const infos = args.map((arg): ParameterTypeInfo => {
      const { name } = arg.getParameterType();
      const sourceReference =
        name === undefined
          ? undefined
          : support.places.parameterTypes.get(name);
      return {
        kind: "ParameterType",
        name,
        text: arg.group.value,
        ...(sourceReference && { sourceReference }),
        step,
      };
    });
    const settled = args.map(() => false);
    /** Once the step's arguments are made (or one failed), a late transformer changes nothing. */
    let made = false;
    const report = () => {
      if (!made) {
        run.running(infos[settled.indexOf(false)] ?? step);
      }
    };
    try {
      const values = args.map((arg, index) => {
        run.running(infos[index]);
        return Promise.resolve(arg.getValue(world)).finally(() => {
          settled[index] = true;
          report();
        });
      });
      report();
      return await Promise.all(values);
    } finally {
      made = true;
      run.running(step);
    }
  };

  /** What `aroundStep` is told of a step that runs (its definition matched: one). */
  const stepInfo = (
    testStep: AssembledTestStep,
    pickleStep: PickleStep,
  ): StepInfo => {
    const [id] = testStep.toMessage().stepDefinitionIds ?? [];
    const stepDefinition =
      id === undefined ? undefined : query.stepDefinition(id);
    if (!stepDefinition) {
      throw new RuntimeError("a prepared step without its step definition");
    }
    const keyword = query.stepOf(pickleStep)?.keyword ?? "";
    return {
      kind: "Step",
      text: `${keyword}${pickleStep.text}`,
      keyword,
      pickleStep,
      pickle,
      stepDefinition,
      testStepId: testStep.id,
      testCaseStartedId,
    };
  };

  const runStep = async (
    testStep: AssembledTestStep,
    pickleStep: PickleStep,
  ): Promise<{ result: TestStepResult; error?: unknown }> => {
    if (isExplicitlySkipped()) {
      return { result: skipped() };
    }
    const prepared = testStep.prepare();
    if (prepared.type === "undefined") {
      query.update({
        suggestion: makeSuggestion({
          newId,
          generator: support.library.getExpressionGenerator(),
          pickleStep,
          makeSnippet: run.makeSnippet,
        }),
      });
      return {
        result: {
          status: TestStepResultStatus.UNDEFINED,
          duration: noDuration(),
        },
      };
    }
    if (prepared.type === "ambiguous") {
      return {
        result: {
          status: TestStepResultStatus.AMBIGUOUS,
          duration: noDuration(),
        },
      };
    }
    if (isSkippingSteps()) {
      return { result: skipped() };
    }
    const definition = support.definitionOf(prepared.fn);
    let stepResults = await runStepHooks(
      testStep.id,
      "BeforeStep",
      beforeStepHooks,
      pickleStep,
      { abortable: true },
    );
    let stepResult: { result: TestStepResult; error?: unknown } | undefined;
    if (
      getWorstTestStepResult(stepResults).status !== TestStepResultStatus.FAILED
    ) {
      const info = stepInfo(testStep, pickleStep);
      stepResult = await invoke(
        definition,
        async () => {
          const parameters = await argumentsOf(prepared.args, info);
          parameters.push(...definition.rules.stepData(prepared.stepArguments));
          return { parameters, lengths: [parameters.length] };
        },
        {
          abortable: true,
          around: { around: run.aroundStep, name: "aroundStep", info },
        },
      );
      stepResults.push(stepResult.result);
    }
    stepResults = stepResults.concat(
      await runStepHooks(testStep.id, "AfterStep", afterStepHooks, pickleStep, {
        abortable: false,
        stepResult,
      }),
    );
    const finalStepResult = getWorstTestStepResult(stepResults);
    finalStepResult.duration = stepResults.reduce(
      (total, { duration }) => TimeConversion.addDurations(total, duration),
      noDuration(),
    );
    return {
      result: finalStepResult,
      ...(stepResult && "error" in stepResult && { error: stepResult.error }),
    };
  };

  /** Cucumber's: retried only if its worst status is FAILED, and attempts remain. */
  const willBeRetried = () =>
    worstResult().status === TestStepResultStatus.FAILED &&
    run.moreAttemptsRemaining;

  query.update({
    testCaseStarted: {
      attempt: run.attempt,
      testCaseId: testCase.id,
      id: testCaseStartedId,
      timestamp: clock.timestamp(),
    },
  });
  // Whether a hook is a Before or After one: before the first step, or after it.
  let didWeRunStepsYet = false;
  let error: unknown;
  try {
    for (const testStep of testCase.testSteps) {
      const message = testStep.toMessage();
      query.update({
        testStepStarted: {
          testCaseStartedId,
          testStepId: testStep.id,
          timestamp: clock.timestamp(),
        },
      });
      failures = [];
      currentTestStepId = testStep.id;
      let testStepResult: TestStepResult;
      if (message.hookId !== undefined) {
        const hookParameter = {
          gherkinDocument,
          pickle,
          testCaseStartedId,
          ...(didWeRunStepsYet && {
            result: resultForHook(worstResult()),
            error,
            willBeRetried: willBeRetried(),
          }),
        };
        const isBeforeHook = !didWeRunStepsYet;
        if (skip || (isSkippingSteps() && isBeforeHook)) {
          testStepResult = skipped();
        } else {
          const prepared = testStep.prepare();
          // A hook's step is always prepared (only a pickle's step can be undefined or ambiguous).
          if (prepared.type !== "prepared") {
            throw new RuntimeError(`a hook's step that is ${prepared.type}`);
          }
          const definition = support.definitionOf(prepared.fn);
          const hook = query.hook(message.hookId);
          if (!hook) {
            throw new RuntimeError("a hook's step without its hook");
          }
          // A Before hook with the host's abort; an After hook never.
          ({ result: testStepResult } = await invoke(
            definition,
            () => hookInvocation(hookParameter),
            {
              abortable: isBeforeHook,
              around: {
                around: run.aroundCaseHook,
                name: "aroundCaseHook",
                info: {
                  kind: isBeforeHook ? "Before" : "After",
                  hook,
                  pickle,
                  testStepId: testStep.id,
                  testCaseStartedId,
                },
              },
            },
          ));
        }
      } else {
        const pickleStep = pickle.steps.find(
          ({ id }) => id === message.pickleStepId,
        );
        if (!pickleStep) {
          throw new RuntimeError("a test step of a step its pickle hasn't");
        }
        const outcome = await runStep(testStep, pickleStep);
        didWeRunStepsYet = true;
        // A step's that ran (it has one: a skipped, undefined or ambiguous step hasn't), so an
        // After hook gets the failing step's error wherever it is: cucumber-js#3032's fix of
        // cucumber-js#3029 (cucumber 13.3.0 kept every step's, a skipped one's clearing it).
        if ("error" in outcome) {
          error = outcome.error;
        }
        testStepResult = outcome.result;
      }
      currentTestStepId = undefined;
      testStepResults.push(testStepResult);
      query.update(
        {
          testStepFinished: {
            testCaseStartedId,
            testStepId: testStep.id,
            testStepResult,
            timestamp: clock.timestamp(),
          },
        },
        failures,
      );
    }
  } finally {
    currentTestStepId = undefined;
    environment.scope.endTestCase();
  }
  const retried = willBeRetried();
  query.update({
    testCaseFinished: {
      testCaseStartedId,
      timestamp: clock.timestamp(),
      willBeRetried: retried,
    },
  });
  return { status: worstResult().status, willBeRetried: retried };
};
