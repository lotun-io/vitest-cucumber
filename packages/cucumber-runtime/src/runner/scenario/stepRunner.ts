// One Gherkin step of a scenario, run as cucumber's test case runner runs it (a port of 13.3.0's
// `runStep`, `lib/runtime/test_case_runner.ts`): undefined (with cucumber's suggestion,
// `./suggestion.ts`), ambiguous, skipped after a result that isn't `PASSED`, or run: its BeforeStep
// hooks, its code unless one of them failed, its AfterStep hooks (`./scenarioHooks.ts`). Its result is
// the worst of theirs, its duration all of theirs. Anywhere.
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
import { failed, functionLimit } from "../code/userCode.ts";
import { noDuration } from "../results/clock.ts";
import type { Attempt } from "./attempt.ts";
import { runStepHooks } from "./scenarioHooks.ts";
import { stepArguments } from "./stepArguments.ts";
import { makeSuggestion } from "./suggestion.ts";

/** A step's result, and, if its code ran and failed, its error. */
interface StepOutcome {
  result: TestStepResult;
  error?: unknown;
}

/** A step whose definition matched: one. */
type PreparedStep = Extract<
  ReturnType<AssembledTestStep["prepare"]>,
  { type: "prepared" }
>;

/** The result of a step nothing ran for. */
const notRun = (status: TestStepResultStatus): StepOutcome => ({
  result: { status, duration: noDuration() },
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

/** Runs a step's code, given its arguments (a transformer that fails, its failure). */
const runStepCode = (
  attempt: Attempt,
  { fn, args, stepArguments: written }: PreparedStep,
  info: StepInfo,
) => {
  const { support, bounds, scenarioTime } = attempt;
  const definition = support.definitionOf(fn);
  return attempt.invoke(definition, {
    invocationOf: async () => {
      const values = await stepArguments(args, info, attempt);
      if (!Array.isArray(values)) {
        return values;
      }
      const data = definition.rules.stepData(written);
      return {
        parameters: values,
        data,
        lengths: [values.length + data.length],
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
): Promise<StepOutcome> => {
  const step = { testStep, pickleStep };
  const before = await runStepHooks(attempt, "BeforeStep", step);
  const hookFailed = before.some(
    ({ status }) => status === TestStepResultStatus.FAILED,
  );
  const ran = hookFailed
    ? undefined
    : await runStepCode(
        attempt,
        prepared,
        stepInfo(testStep, pickleStep, attempt),
      );
  const after = await runStepHooks(attempt, "AfterStep", { ...step, ran });
  const results = [...before, ...(ran ? [ran.result] : []), ...after];
  return {
    result: {
      ...getWorstTestStepResult(results),
      duration: results.reduce(
        (total, { duration }) => TimeConversion.addDurations(total, duration),
        noDuration(),
      ),
    },
    ...(ran?.failure && { error: ran.error }),
  };
};

/** Runs a test step of a Gherkin step: its outcome. */
export const runStep = async (
  attempt: Attempt,
  testStep: AssembledTestStep,
): Promise<StepOutcome> => {
  const { results, bounds, dryRun, query, support } = attempt;
  const { status } = results.worst();
  // Skipped by its scenario (a hook or step returned "skipped"): not even looked at.
  if (!dryRun && status === TestStepResultStatus.SKIPPED) {
    return { result: skippedResult() };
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
    return { result: skippedResult() };
  }
  // Cancelled before it began: none of its hooks run, those that clean up after it neither.
  if (bounds.signal?.aborted) {
    const outcome = failedDefinition(failed(bounds.signal.reason));
    attempt.fail(outcome.failure, bounds);
    return outcome;
  }
  return runWithHooks(attempt, testStep, pickleStep, prepared);
};
