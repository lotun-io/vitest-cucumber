// A scenario's hooks: its Before and After hooks, each a test step, and its steps' BeforeStep and
// AfterStep hooks, which have none. Which of them run, by their kind's rules: `../code/hooks.ts`.
//
// - A skipped Before or After hook's test step is `SKIPPED`, a skipped step hook says nothing.
// - Without a limit of its own a hook shares the scenario's time, an After hook a fresh one of the
//   same length: what cleans up has time whatever ran before it (an AfterStep hook too, once the
//   scenario's ran out).
// - What a hook gets of the pickle and the document is the user's code's copy (`./attempt.ts`), and
//   its `result` (an After hook's, an AfterStep hook's) one of its own. Cucumber hands
//   over the recorded result itself, so a hook that writes to it changes the run's verdict but not
//   what was already reported (and in parallel runs not even the reports), which its maintainers
//   don't support (cucumber-js#1724: "rewrite history doesn't seem workable"). Here a hook reads
//   it, and shares what it needs through the World.
// Anywhere.
import type { AssembledTestStep } from "@cucumber/core";
import type { PickleStep, TestStepResult } from "@cucumber/messages";
import type { CaseHookInfo, StepHookInfo } from "../../types/around.ts";
import type {
  InvocationResult,
  InvocationStep,
} from "../../types/convention.ts";
import type { Definition } from "../../types/supportCode.ts";
import { RuntimeError } from "../../utils/errors.ts";
import { jsonCopy } from "../../utils/jsonCopy.ts";
import { type DefinitionOutcome, skippedResult } from "../code/definition.ts";
import { hookBounds, hookLimit, runHooks } from "../code/hooks.ts";
import { firstFailed } from "../results/failure.ts";
import type { Attempt } from "./attempt.ts";

/** The time a hook of `kind` shares, asked as it starts. */
const timeOf = (
  kind: (CaseHookInfo | StepHookInfo)["kind"],
  { scenarioTime, cleanupTime }: Attempt,
) =>
  kind === "After" || (kind === "AfterStep" && scenarioTime?.left() === 0)
    ? cleanupTime
    : scenarioTime;

/** What a hook gets besides what every hook gets, by its kind. */
interface HookData {
  /** The rest of its hook parameter, as cucumber's hooks have it. */
  parameter: object;
  /** How the scenario (an After hook's) or the step (an AfterStep hook's) ended. */
  result?: InvocationResult;
  /** Its step (a BeforeStep or AfterStep hook's). */
  step?: InvocationStep;
}

/** Runs a hook's code, given what every hook gets and `dataOf()`: its result. */
const invokeHook = async (
  attempt: Attempt,
  definition: Definition,
  info: CaseHookInfo | StepHookInfo,
  dataOf: () => HookData,
) => {
  const { forUser, testCaseStartedId, bounds } = attempt;
  const { pickle, gherkinDocument } = forUser;
  const { kind } = info;
  const { result } = await attempt.invoke(definition, {
    info,
    invocationOf: () => {
      const { parameter, step, result: ended } = dataOf();
      return {
        parameters: [],
        data: [{ gherkinDocument, pickle, testCaseStartedId, ...parameter }],
        // 0 or 1 arguments, or 2 with a callback.
        lengths: [0, 1],
        ...(step && { step }),
        ...(ended && { result: ended }),
      };
    },
    limitOf: hookLimit(kind, definition.ownTimeout, bounds.timeouts, () =>
      timeOf(kind, attempt),
    ),
    bounds: hookBounds(kind, bounds),
  });
  return result;
};

/** A Before or After hook's test step, with its hook's message and its definition. */
const caseHookOf = (
  testStep: AssembledTestStep,
  { support, query }: Attempt,
) => {
  const prepared = testStep.prepare();
  // A hook's step is always prepared (only a pickle's step can be undefined or ambiguous).
  if (prepared.type !== "prepared") {
    throw new RuntimeError(`a hook's step that is ${prepared.type}`, {
      kind: "internal",
    });
  }
  const { hookId } = testStep.toMessage();
  const hook = hookId === undefined ? undefined : query.hook(hookId);
  if (!hook) {
    throw new RuntimeError("a hook's step without its hook", {
      kind: "internal",
    });
  }
  const definition = support.definitionOf(prepared.fn);
  return { testStep, hook, definition, builder: definition.builder };
};

/** What an After hook gets of the scenario so far. */
export interface ScenarioSoFar {
  result: TestStepResult;
  /** The error behind it: the first, whatever failed (cucumber's, a value that isn't one its text). */
  error: unknown;
  /** All of them, each an Error. */
  errors: Error[];
  willBeRetried: boolean;
}

/** Runs the Before hooks, or the After hooks (each given the scenario `soFar`): `testSteps`. */
export const runCaseHooks = (
  attempt: Attempt,
  kind: CaseHookInfo["kind"],
  testSteps: readonly AssembledTestStep[],
  soFar?: () => ScenarioSoFar,
) =>
  runHooks(
    kind,
    testSteps.map((testStep) => caseHookOf(testStep, attempt)),
    attempt.hookRun,
    ({ testStep, hook, definition }, skip) =>
      attempt.results.runTestStep(testStep, async () => {
        if (skip) {
          return skippedResult();
        }
        const { pickle, testCaseStartedId } = attempt;
        const info: CaseHookInfo = {
          kind,
          hook,
          pickle,
          testStepId: testStep.id,
          testCaseStartedId,
        };
        return invokeHook(attempt, definition, info, () => {
          if (!soFar) {
            return { parameter: {} };
          }
          const { result, error, errors, willBeRetried } = soFar();
          return {
            parameter: { result: jsonCopy(result), error, willBeRetried },
            result: { status: result.status, errors },
          };
        });
      }),
  );

/**
 * Runs the BeforeStep hooks, or the AfterStep hooks (in reverse, given the step's result, if it
 * ran), that apply to the scenario (by its tags): their results.
 */
export const runStepHooks = async (
  attempt: Attempt,
  kind: StepHookInfo["kind"],
  {
    testStep: { id: testStepId },
    pickleStep,
    stepArguments,
    ran,
  }: {
    testStep: AssembledTestStep;
    pickleStep: PickleStep;
    stepArguments: InvocationStep["arguments"];
    ran?: DefinitionOutcome | undefined;
  },
) => {
  const { pickle, testCaseStartedId, support, forUser } = attempt;
  const tagNames = pickle.tags.map(({ name }) => name);
  const hooks =
    kind === "BeforeStep"
      ? support.beforeStepHooks
      : [...support.afterStepHooks].reverse();
  const results: TestStepResult[] = [];
  await runHooks(
    kind,
    hooks.filter(({ tags }) => !tags || tags.evaluate(tagNames)),
    attempt.hookRun,
    async (hook, skip) => {
      if (skip) {
        return undefined;
      }
      const info: StepHookInfo = {
        kind,
        ...(hook.tagExpression !== undefined && {
          tagExpression: hook.tagExpression,
        }),
        sourceReference: hook.sourceReference,
        pickleStep,
        pickle,
        testStepId,
        testCaseStartedId,
      };
      const result = await invokeHook(attempt, hook, info, () => {
        const copy = forUser.stepOf(pickleStep);
        return {
          parameter: {
            pickleStep: copy,
            testStepId,
            result: ran && jsonCopy(ran.result),
            error: ran && firstFailed(ran.failures)?.error,
          },
          step: { pickle: copy, arguments: stepArguments },
          ...(ran && {
            result: {
              status: ran.result.status,
              errors: ran.failures.map(({ asError }) => asError),
            },
          }),
        };
      });
      results.push(result);
      return result.status;
    },
  );
  return results;
};
