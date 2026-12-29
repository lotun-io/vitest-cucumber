// A run's outcome as its Vitest test or hook has it: its failures, a scenario step's at its line in
// the feature file, a hook's at its definition; a value that isn't an error (no stack of its own) an
// error named after what threw it (a step, a hook, a transformer, a maker), at its step's line, if
// it ran for one, then its definition; a timeout, a BeforeAll or AfterAll hook's too, at what timed out
// (`./timeoutError.ts`); a run that failed with none of its own (undefined, ambiguous
// or pending steps, or a pending hook) fails with one error at the first one's place: its text,
// then cucumber's summary (`../summary/summary.ts`: in its message, which every reporter keeps);
// one that succeeded without passing (a skipped step or hook, a pending one without `strict`, a dry
// run) is skipped, its note the first one's, with its reason if its code gave one. One its cancel
// stopped, where nothing failed, is cancelled: its host ends its test with the cancel's reason. What
// stopped a step or hook (skipped, pending, cancelled), and what its code threw then, isn't shown: a
// hook's `result.errors` has it. Its failures as a Vitest host throws them:
// `../errors/serializedErrors.ts`. Anywhere.
import {
  getWorstTestStepResult,
  TestStepResultStatus,
} from "@cucumber/messages";
import {
  type CurrentDefinition,
  type Query,
  type Run,
  type RunFailure,
  RuntimeError,
} from "@lotun/cucumber-runtime";
import { internalMessage, pluginMessage } from "../../utils/errors.ts";
import { isError } from "../../utils/errorTree.ts";
import type { Failure } from "../errors/serializedErrors.ts";
import { shownError } from "../errors/shownError.ts";
import {
  type CallFrame,
  errorAt,
  type StepFrame,
  withFrames,
} from "../errors/stacks.ts";
import { summaryOf } from "../summary/summary.ts";
import { definitionFrame, type DefinitionPlaces, stepFrame } from "./frames.ts";
import { placeOf, shownTimeout } from "./timeoutError.ts";

/**
 * What a run's outcome asks of its test: to fail, to be skipped (with a note), to end as cancelled, or
 * nothing.
 */
export type RunOutcome =
  | { failures: Failure[] }
  | { skip: string | undefined }
  | { cancelled: true }
  | Record<never, never>;

/**
 * A scenario's run's: where its definitions are found (`./frames.ts`), its feature file (with `/`),
 * whether its summary has colors.
 */
export interface ScenarioOf extends DefinitionPlaces {
  uri: string;
  colors: boolean;
}

/**
 * A test step's text, whether it's a hook's, and its frame (none without `scenario`): a step's at
 * its line in the feature file, a hook's its definition's (`definitionFrame`).
 */
const stepAt = (
  query: Query,
  testStepId: string | undefined,
  scenario: ScenarioOf | undefined,
): { text: string; hook: boolean; frame?: StepFrame | CallFrame } => {
  const { text, location, sourceReference } = query.testStepOf(testStepId);
  const hook = location === undefined && sourceReference !== undefined;
  if (!scenario) {
    return { text, hook };
  }
  if (location) {
    return { text, hook, frame: stepFrame(scenario, location) };
  }
  const { uri, location: at } = sourceReference ?? {};
  return uri === undefined || !at
    ? { text, hook }
    : { text, hook, frame: definitionFrame(scenario, uri, at) };
};

/**
 * The text of an error made of a value `definition` threw: a step's code or a scenario's hook, its
 * test step's (`text`); anything else, what it's defined with.
 */
const textOf = (definition: CurrentDefinition | undefined, text: string) => {
  switch (definition?.kind) {
    case "BeforeStep":
    case "AfterStep":
      return definition.kind;
    case "BeforeAll":
    case "AfterAll":
      return definition.name
        ? `${definition.kind} (${definition.name})`
        : definition.kind;
    case "ParameterType":
      return `{${definition.name ?? ""}}`;
    case "World":
      return "world";
    case "Context":
      return "context";
    default:
      return text;
  }
};

/** The runtime's timeout, if `value` is one. */
const timeoutOf = (value: unknown) =>
  value instanceof RuntimeError && value.timeout ? value : undefined;

/**
 * A step's or hook's thrown value as the plugin shows it: a timeout in its words, a runtime's error the plugin's (a run that
 * crashed: a bug of its), an error as it is, any other value an error with `text` (at `frames`,
 * if given), the value its cause. An error from another realm is one too (`isError`), so
 * an object. Every host's (Storybook's step panel's too).
 */
export const shownFailure = (
  thrown: unknown,
  {
    text,
    frames = [],
  }: { text: string; frames?: readonly (StepFrame | CallFrame)[] },
): object => {
  const timeout = timeoutOf(thrown);
  if (timeout) {
    return shownTimeout(timeout);
  }
  const value = shownError(thrown);
  if (isError(value)) {
    return value;
  }
  const error = new Error(text, { cause: value });
  error.stack = withFrames(String(error), frames);
  return error;
};

/**
 * `failure` as the plugin shows it (`shownFailure`), at `step`'s frame: an error keeps its own
 * frames, a step's line put first by the host (`frame`; a hook's error none); a value made an
 * error has its frame already. Whether it's an error is the thrown value's own (`shownError`
 * makes an error only of one). A timeout has its frames, its definition found in `places`.
 */
const failureOf = (
  { value: failure, definition }: RunFailure,
  step: ReturnType<typeof stepAt>,
  places: DefinitionPlaces | undefined,
): Failure => {
  const { hook, frame } = step;
  const timeout = timeoutOf(failure);
  if (timeout) {
    return {
      value: shownTimeout(timeout, {
        ...(!hook && frame && "file" in frame && { step: frame }),
        ...(places && { places }),
      }),
    };
  }
  const { uri, location } = (definition && placeOf(definition)) ?? {};
  const value = shownFailure(failure, {
    text: textOf(definition, step.text),
    frames: [
      ...(frame && !hook ? [frame] : []),
      ...(places && uri !== undefined && location
        ? [definitionFrame(places, uri, location)]
        : []),
    ],
  });
  return isError(failure) && frame && !hook && "file" in frame
    ? { value, frame }
    : { value };
};

/**
 * The error of undefined, pending or ambiguous steps (the first one's, `testStepId`): its text at
 * its line, then the scenario's summary; if the summary fails (a bug of the plugin's), that error,
 * at the same line.
 */
const unexplainedError = (
  query: Query,
  testStepId: string | undefined,
  scenario: ScenarioOf,
) => {
  const { text, frame } = stepAt(query, testStepId, scenario);
  const { colors } = scenario;
  let summary: string | undefined;
  try {
    summary = summaryOf({ query, colors });
  } catch (error) {
    return errorAt(
      internalMessage(`cucumber's summary of "${text}" failed`),
      frame,
      error,
    );
  }
  return errorAt(`${text}${summary ? `\n\n${summary}` : ""}`, frame);
};

/**
 * `run`'s outcome; `scenario` a scenario's run's (none for a BeforeAll or AfterAll run, whose
 * `places` finds a timed out one's definition).
 */
export const outcomeOf = (
  { success, query }: Run,
  scenario?: ScenarioOf,
  places: DefinitionPlaces | undefined = scenario,
): RunOutcome => {
  const thrown = [
    ...query.results().flatMap(({ testStepId, failures: errors }) => {
      const step = stepAt(query, testStepId, scenario);
      return errors.map((failure) => ({ failure, step }));
    }),
    ...query.testRunFailures().map((failure) => ({
      failure,
      step: { text: pluginMessage("the run failed"), hook: false },
    })),
  ];
  const failures = thrown
    .filter(({ failure }) => !failure.stopped)
    .map(({ failure, step }) => failureOf(failure, step, places));
  if (failures.length > 0) {
    return { failures };
  }
  if (thrown.some(({ failure }) => failure.stopped === "cancelled")) {
    return { cancelled: true };
  }
  const unexplained = query.firstUnexplained();
  // What a skipped test's note names: the first undefined, ambiguous or pending one, else the first
  // skipped one (its steps after it are skipped too).
  const noted =
    unexplained ??
    query
      .results()
      .find(({ result }) => result.status === TestStepResultStatus.SKIPPED);
  const step = noted && stepAt(query, noted.testStepId, scenario);
  const describe = () =>
    noted &&
    step &&
    `${noted.result.status.toLowerCase()} ${step.hook ? "hook" : "step"}: ${step.text}${noted.result.message ? ` (${noted.result.message})` : ""}`;
  if (!success) {
    return {
      failures: [
        {
          value:
            unexplained && scenario
              ? unexplainedError(query, unexplained.testStepId, scenario)
              : errorAt(
                  pluginMessage(describe() ?? "the run failed"),
                  step?.frame,
                ),
        },
      ],
    };
  }
  const results = query.results().map(({ result }) => result);
  if (
    results.length > 0 &&
    getWorstTestStepResult(results).status !== TestStepResultStatus.PASSED
  ) {
    return { skip: describe() };
  }
  return {};
};
