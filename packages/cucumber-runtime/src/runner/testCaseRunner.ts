// One test case, run as cucumber's test case runner runs one attempt (a port of 13.3.0's
// `lib/runtime/test_case_runner.ts`, with its `step_runner.ts`): a World per test case (its `attach`,
// `log` and `link` emit attachments while a step or hook runs, its parameters a clone of the world
// parameters), then each test step in order with its messages (`testStepStarted`, `testStepFinished`).
// Once a result isn't `PASSED`, later steps are skipped and Before hooks too, After hooks still run
// (they get the worst result so far). A hook's `result` (an After hook's, an AfterStep hook's) is a
// copy of its own (the user's call, 2026-11-28): cucumber hands over the recorded result itself, so
// a hook that writes to it changes the run's verdict but not what was already reported (and in
// parallel runs not even the reports), which its maintainers don't support (cucumber-js#1724:
// "rewrite history doesn't seem workable"). Here a hook reads it, and shares what it needs through
// the World.
// A step runs between the `BeforeStep` hooks that apply (by tags) and the `AfterStep` hooks (in
// reverse), unless a BeforeStep hook failed. Each definition gets cucumber's parameters (a step: its
// arguments' values, then its data table or doc string; a hook: its hook parameter) and its arity
// check, or, a `"@lotun"` call's, the World first, a step's `{ dataTable, docString }` always, no
// arity check (its
// call's convention). The World is a `world` call's function's, if there's one (awaited). An
// attempt is the host's (its number and whether more remain), its `willBeRetried` cucumber's (a
// host's retries stop when it's false). An undefined step's suggestion is cucumber's
// (`./suggestion.ts`). The host's abort (`signal`) fails the Before hook, BeforeStep hook or step
// that's running, or the next one, as its timeout would (`./userCode.ts`), so cucumber's flow goes
// on as after any failure: later steps and Before hooks skipped, After and AfterStep hooks run (never
// aborted: what cleans up still runs, as after cucumber's timeout).
// Anywhere.
import type { AssembledTestCase, AssembledTestStep } from "@cucumber/core";
import {
  getWorstTestStepResult,
  TestStepResultStatus,
  TimeConversion,
  type Envelope,
  type GherkinDocument,
  type Pickle,
  type PickleDocString,
  type PickleStep,
  type PickleTable,
  type Step,
  type TestStepResult,
} from "@cucumber/messages";
import { AttachmentManager } from "../cucumber/attachmentManager.ts";
import { DataTable } from "../cucumber/dataTable.ts";
import { noAttachments } from "../cucumber/noAttachments.ts";
import { World as DefaultWorld } from "../cucumber/world.ts";
import type { Timers } from "../environment/timers.ts";
import type { DataTables } from "../types/run.ts";
import type {
  ResolvedEnvironment,
  Uncaught,
} from "../types/runtimeEnvironment.ts";
import type {
  Convention,
  Definition,
  StepHook,
  SupportCode,
  WorldConstructor,
} from "../types/supportCode.ts";
import type { IWorldOptions } from "../types/world.ts";
import { RuntimeError } from "../utils/errors.ts";
import { createClock, noDuration, type Clock } from "./clock.ts";
import { withFailures } from "./failures.ts";
import { formatSimpleError } from "./formatError.ts";
import { makeSuggestion } from "./suggestion.ts";
import {
  abortedOutcome,
  errorOf,
  runUserCode,
  type UserCodeOutcome,
} from "./userCode.ts";

interface TestCaseRun {
  gherkinDocument: GherkinDocument;
  pickle: Pickle;
  testCase: AssembledTestCase;
  support: SupportCode;
  worldParameters: unknown;
  /** A dry run: no hook runs, a defined step is skipped. */
  skip: boolean;
  newId: () => string;
  workerId: string;
  /** Its attempt, Vitest's, and whether more remain (cucumber's `willBeRetried`). */
  attempt: number;
  moreAttemptsRemaining: boolean;
  /** The host's abort, if it has one (`runScenario`'s `signal`). */
  signal: AbortSignal | undefined;
  emit(envelope: Envelope): void;
  /** A pickle step's Gherkin step (the run's query's: its keyword labels the step in `aroundTestStep`). */
  stepOf(pickleStep: PickleStep): Step | undefined;
  /** The host's settings, with the defaults (`../types/runtimeEnvironment.ts`). */
  environment: ResolvedEnvironment;
  /** An undefined step's snippets' syntax (`./suggestion.ts`). */
  snippets: Convention;
  /** Each convention's data table class (`DataTables`; the runtime's `DataTable` by default). */
  dataTables: DataTables;
  /** Whether the World's `attach`, `log` and `link` make attachments (`RuntimeOptions`). */
  attachments: boolean;
}

/**
 * What a definition gets, and how many of them its code may take if it's synchronous or returns a
 * promise (`lengths`; one more than the last: with cucumber's callback), as cucumber's
 * `getInvocationParameters` has them.
 */
interface Invocation {
  parameters: unknown[];
  lengths: number[];
}

/** A hook's invocation: its hook parameter; 0 or 1 arguments, or 2 with a callback. */
const hookInvocation = (hookParameter: object): Invocation => ({
  parameters: [hookParameter],
  lengths: [0, 1],
});

/**
 * The arguments `definition`'s code is called with for `invocation`, and whether it may: cucumber's,
 * with its arity check (`lengths`, or one more with its callback); a `"@lotun"` call's with the World
 * first, always (no arity check, no callback).
 */
const callOf = (
  { code, convention }: Definition,
  { parameters, lengths }: Invocation,
  world: unknown,
) => {
  if (convention === "@lotun") {
    return {
      args: [world, ...parameters],
      valid: true,
      invalidCodeLengthMessage: () => "",
    };
  }
  const callback = Math.max(...lengths) + 1;
  return {
    args: parameters,
    valid: [...lengths, callback].includes(code.length),
    /** Cucumber's `buildInvalidCodeLengthMessage`. */
    invalidCodeLengthMessage: () =>
      `function has ${String(code.length)} arguments, should have ${lengths.join(" or ")} (if synchronous or returning a promise) or ${String(callback)} (if accepting a callback)`,
  };
};

/**
 * A `"@lotun"` step's last argument, always passed: its data table and its doc string, each
 * `undefined` if it has none (a step may have both). Its keys in the step's own order (Gherkin's), the
 * missing ones after.
 */
const lotunStepData = (
  stepArguments: readonly (PickleTable | PickleDocString)[],
  Table: new (table: PickleTable) => unknown,
) => {
  const data: { dataTable?: unknown; docString?: string } = {};
  for (const argument of stepArguments) {
    if ("rows" in argument) {
      data.dataTable = new Table(argument);
    } else {
      data.docString = argument.content;
    }
  }
  data.dataTable ??= undefined;
  data.docString ??= undefined;
  return data;
};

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
  const { args, valid, invalidCodeLengthMessage } = callOf(
    definition,
    invocation,
    world,
  );
  if (!valid) {
    // Cucumber's message is text; the test's error, an Error of it.
    const message = invalidCodeLengthMessage();
    return { error: message, failure: { value: new Error(message) } };
  }
  return runUserCode({
    args,
    thisArg: world,
    fn: definition.code,
    timeout: definition.timeout ?? defaultTimeout,
    uncaught,
    timers,
    signal,
    callback: definition.convention !== "@lotun",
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
    emit,
    stepOf,
    environment,
    snippets,
    dataTables,
    attachments: attaching,
    signal,
  } = run;
  const defaultTimeout = environment.defaultTimeouts.test;
  const clock = createClock(environment.timers);
  const testCaseStartedId = newId();
  let currentTestStepId: string | undefined;

  const attachments = new AttachmentManager(({ data, media, fileName }) => {
    if (currentTestStepId === undefined) {
      throw new Error(
        "Cannot attach when a step/hook is not running. Ensure your step/hook waits for the attach to finish.",
      );
    }
    emit({
      attachment: {
        body: data,
        contentEncoding: media.encoding,
        mediaType: media.contentType,
        ...(fileName !== undefined && { fileName }),
        testCaseStartedId,
        testStepId: currentTestStepId,
        timestamp: clock.timestamp(),
      },
    });
  });
  // A `world` call's function's World (given the parameters alone, awaited), else the user's
  // class's or cucumber's, made with the test case's options.
  const parameters = structuredClone(run.worldParameters);
  const World: WorldConstructor = support.World ?? DefaultWorld;
  const world = support.makeWorld
    ? await support.makeWorld({ parameters })
    : new World({
        ...(attaching
          ? {
              // Cucumber's `attach` is overloaded (text, `Buffer`, stream); the manager implements
              // them in one signature, as cucumber's own does, which TypeScript can't match to the
              // overloads.
              attach: attachments.create.bind(
                attachments,
              ) as IWorldOptions["attach"],
              log: attachments.log.bind(attachments),
              link: attachments.link.bind(attachments),
            }
          : noAttachments),
        parameters,
      });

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

  /** The running test step's failures (its definitions' real errors: `./failures.ts`). */
  let failures: unknown[] = [];

  /**
   * Runs one of the test case's definitions, keeping its failure with the running test step's; a
   * step's inside the host's `aroundTestStep`, with its `label` (`RuntimeEnvironment["aroundTestStep"]`);
   * `abortable` (a Before hook's, a BeforeStep hook's, a step's) with the host's abort.
   */
  const invoke = async (
    definition: Definition,
    invocationOf: DefinitionCall["invocationOf"],
    { label, abortable }: { label?: string; abortable: boolean },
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
    const outcome = await (label !== undefined && environment.aroundTestStep
      ? environment.aroundTestStep(label, call)
      : call());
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
        { abortable },
      );
      results.push(result);
    }
    return results;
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
      emit({
        suggestion: makeSuggestion({
          newId,
          generator: support.library.getExpressionGenerator(),
          pickleStep,
          syntax: snippets,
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
      beforeStepHooks,
      pickleStep,
      { abortable: true },
    );
    let stepResult: { result: TestStepResult; error?: unknown } | undefined;
    if (
      getWorstTestStepResult(stepResults).status !== TestStepResultStatus.FAILED
    ) {
      stepResult = await invoke(
        definition,
        async () => {
          const parameters = await Promise.all(
            prepared.args.map((arg) => arg.getValue(world)),
          );
          const Table = dataTables[definition.convention] ?? DataTable;
          parameters.push(
            ...(definition.convention === "@lotun"
              ? [lotunStepData(prepared.stepArguments, Table)]
              : prepared.stepArguments.map((argument) =>
                  "rows" in argument ? new Table(argument) : argument.content,
                )),
          );
          return { parameters, lengths: [parameters.length] };
        },
        {
          label: `${stepOf(pickleStep)?.keyword ?? ""}${pickleStep.text}`,
          abortable: true,
        },
      );
      stepResults.push(stepResult.result);
    }
    stepResults = stepResults.concat(
      await runStepHooks(testStep.id, afterStepHooks, pickleStep, {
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

  emit({
    testCaseStarted: {
      attempt: run.attempt,
      testCaseId: testCase.id,
      id: testCaseStartedId,
      timestamp: clock.timestamp(),
      workerId: run.workerId,
    },
  });
  // Whether a hook is a Before or After one: before the first step, or after it.
  let didWeRunStepsYet = false;
  let error: unknown;
  try {
    for (const testStep of testCase.testSteps) {
      const message = testStep.toMessage();
      emit({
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
            throw new RuntimeError(`a hook's step that is ${prepared.type}`, {
              kind: "internal",
            });
          }
          const definition = support.definitionOf(prepared.fn);
          // A Before hook with the host's abort; an After hook never.
          ({ result: testStepResult } = await invoke(
            definition,
            () => hookInvocation(hookParameter),
            { abortable: isBeforeHook },
          ));
        }
      } else {
        const pickleStep = pickle.steps.find(
          ({ id }) => id === message.pickleStepId,
        );
        if (!pickleStep) {
          throw new RuntimeError("a test step of a step its pickle hasn't", {
            kind: "internal",
          });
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
      emit({
        testStepFinished: {
          testCaseStartedId,
          testStepId: testStep.id,
          testStepResult: withFailures(testStepResult, failures),
          timestamp: clock.timestamp(),
        },
      });
    }
  } finally {
    currentTestStepId = undefined;
    environment.scope.endTestCase();
  }
  const retried = willBeRetried();
  emit({
    testCaseFinished: {
      testCaseStartedId,
      timestamp: clock.timestamp(),
      willBeRetried: retried,
    },
  });
  return { status: worstResult().status, willBeRetried: retried };
};
