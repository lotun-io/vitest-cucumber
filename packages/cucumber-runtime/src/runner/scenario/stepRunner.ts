// One Gherkin step of a scenario, run as cucumber's test case runner runs it (a port of 13.3.0's
// `runStep`, `lib/runtime/test_case_runner.ts`): undefined (with cucumber's suggestion,
// `./suggestion.ts`), ambiguous, skipped after a result that isn't `PASSED`, or run: its BeforeStep
// hooks, its code if they all passed, its AfterStep hooks (`./scenarioHooks.ts`). Its result is the
// worst of theirs, its duration all of theirs. A skipped or pending BeforeStep
// hook stops its step, as a Before hook its scenario; cucumber still runs the step's code. Anywhere.
import type { AssembledTestStep } from "@cucumber/core";
import {
  getWorstTestStepResult,
  type PickleStep,
  type TestStepResult,
  TestStepResultStatus,
  TimeConversion,
} from "@cucumber/messages";
import type { StepInfo } from "../../types/around.ts";
import { RuntimeError } from "../../utils/errors.ts";
import { failedDefinition, skippedResult } from "../code/definition.ts";
import { abortedOutcome, functionLimit } from "../code/userCode.ts";
import { noDuration } from "../results/clock.ts";
import { failureOf } from "../results/failure.ts";
import type { Attempt } from "./attempt.ts";
import { runStepHooks } from "./scenarioHooks.ts";
import { stepArguments } from "./stepArguments.ts";
import { makeSuggestion } from "./suggestion.ts";

/** A step whose definition matched: one. */
type PreparedStep = Extract<
  ReturnType<AssembledTestStep["prepare"]>,
  { type: "prepared" }
>;

/** The result of a step nothing ran for. */
const notRun = (status: TestStepResultStatus): TestStepResult => ({
  status,
  duration: noDuration(),
});

/** The pickle's step a test step is of. */
const pickleStepOf = (testStep: AssembledTestStep, { pickle }: Attempt) => {
  const { pickleStepId } = testStep.toMessage();
  const pickleStep = pickle.steps.find(({ id }) => id === pickleStepId);
  if (!pickleStep) {
    throw new RuntimeError("a test step of a step its pickle hasn't", {
      kind: "internal",
    });
  }
  return pickleStep;
};

/** What the host's around is told of a step that runs. */
const stepInfo = (
  testStep: AssembledTestStep,
  pickleStep: PickleStep,
  { query, pickle, testCaseStartedId }: Attempt,
): StepInfo => {
  const [id] = testStep.toMessage().stepDefinitionIds ?? [];
  const stepDefinition =
    id === undefined ? undefined : query.stepDefinition(id);
  if (!stepDefinition) {
    throw new RuntimeError("a prepared step without its step definition", {
      kind: "internal",
    });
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

/** Runs a step's code, given its arguments (transformers that fail, their failures: its code isn't called). */
const runStepCode = async (
  attempt: Attempt,
  { fn, args, stepArguments: written }: PreparedStep,
  info: StepInfo,
) => {
  const { support, bounds, scenarioTime, forUser } = attempt;
  const definition = support.definitionOf(fn);
  return attempt.invoke(definition, {
    invocationOf: async () => {
      const { values, failed } = await stepArguments(args, info, attempt);
      if (failed.length > 0) {
        return failed;
      }
      const data = definition.rules.stepData(written);
      return {
        parameters: values,
        data,
        lengths: [values.length + data.length],
        step: { pickle: forUser.stepOf(info.pickleStep), arguments: written },
      };
    },
    info,
    limitOf: functionLimit({
      kind: "step",
      own: definition.ownTimeout,
      fallback: bounds.timeouts.step,
      shares: () => scenarioTime,
    }),
    bounds,
  });
};

/** Runs a step's BeforeStep hooks, its code, its AfterStep hooks. */
const runWithHooks = async (
  attempt: Attempt,
  testStep: AssembledTestStep,
  pickleStep: PickleStep,
  prepared: PreparedStep,
): Promise<TestStepResult> => {
  const step = {
    testStep,
    pickleStep,
    stepArguments: prepared.stepArguments,
  };
  const before = await runStepHooks(attempt, "BeforeStep", step);
  const stopped = before.some(
    ({ status }) => status !== TestStepResultStatus.PASSED,
  );
  const ran = stopped
    ? undefined
    : await runStepCode(
        attempt,
        prepared,
        stepInfo(testStep, pickleStep, attempt),
      );
  const after = await runStepHooks(attempt, "AfterStep", { ...step, ran });
  const results = [...before, ...(ran ? [ran.result] : []), ...after];
  return {
    ...getWorstTestStepResult(results),
    duration: results.reduce(
      (total, { duration }) => TimeConversion.addDurations(total, duration),
      noDuration(),
    ),
  };
};

/** Runs a test step of a Gherkin step as `runStep` does, but for what breaks the run itself. */
const runGherkinStep = async (
  attempt: Attempt,
  testStep: AssembledTestStep,
): Promise<TestStepResult> => {
  const { results, bounds, dryRun, query, support } = attempt;
  const { status } = results.worst();
  // Skipped by its scenario (a hook or step skipped it): not even looked at.
  if (!dryRun && status === TestStepResultStatus.SKIPPED) {
    return skippedResult();
  }
  const pickleStep = pickleStepOf(testStep, attempt);
  const prepared = testStep.prepare();
  if (prepared.type === "undefined") {
    query.update({
      suggestion: makeSuggestion({
        newId: attempt.newId,
        generator: support.library.getExpressionGenerator(),
        pickleStep,
        makeSnippet: attempt.makeSnippet,
      }),
    });
    return notRun(TestStepResultStatus.UNDEFINED);
  }
  if (prepared.type === "ambiguous") {
    return notRun(TestStepResultStatus.AMBIGUOUS);
  }
  if (status !== TestStepResultStatus.PASSED) {
    return skippedResult();
  }
  // Cancelled before it began: none of its hooks run, those that clean up after it neither.
  const cancelled = abortedOutcome(bounds.signal);
  if (cancelled) {
    const outcome = failedDefinition([cancelled]);
    attempt.fail(outcome.failures, bounds);
    return outcome.result;
  }
  return runWithHooks(attempt, testStep, pickleStep, prepared);
};

/**
 * Runs a test step of a Gherkin step: its outcome. It never rejects: what breaks outside the user's code
 * (the host's snippet, a bug of the runtime's) is the step's failure, and the scenario goes on to what
 * cleans up.
 */
export const runStep = (
  attempt: Attempt,
  testStep: AssembledTestStep,
): Promise<TestStepResult> =>
  runGherkinStep(attempt, testStep).catch((thrown: unknown) => {
    const outcome = failedDefinition([failureOf(thrown)]);
    attempt.fail(outcome.failures, attempt.bounds);
    return outcome.result;
  });
