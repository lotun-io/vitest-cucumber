// A run's outcome as its Vitest test or hook has it: its failures, a scenario step's at its line in
// the feature file, a hook's at its definition (only a value without a stack of its own: an error's
// own frames point inside the hook); a run that failed with none of its own (undefined, ambiguous
// or pending steps, or a pending hook) fails with one error at the first one's place: its text,
// then cucumber's summary (`../summary/summary.ts`: in its message, which every reporter keeps);
// one that succeeded without passing (a skipped step or hook, a pending one without `strict`, a dry
// run) is skipped, its note the first one's. Its failures as a Vitest host throws them:
// `../errors/serializedErrors.ts`. Anywhere.
import {
  getWorstTestStepResult,
  TestStepResultStatus,
} from "@cucumber/messages";
import { failuresOf, type Query, type Run } from "@lotun/cucumber-runtime";
import {
  internalMessage,
  pluginMessage,
  shownError,
} from "../../utils/errors.ts";
import { isError } from "../errors/errorKinds.ts";
import type { Failure } from "../errors/serializedErrors.ts";
import { type CallFrame, errorAt, type StepFrame } from "../errors/stacks.ts";
import { placeKey } from "../platform/locate.ts";
import { summaryOf } from "../summary/summary.ts";

/** What a run's outcome asks of its test: to fail, to be skipped (with a note), or nothing. */
export type Outcome =
  { failures: Failure[] } | { skip: string | undefined } | Record<never, never>;

/**
 * A scenario's run's: its project's root and feature file (with `/`), whether its summary has
 * colors, each definition's call's recorded frame by its place (`../platform/locate.ts`'s
 * `callFramesOf`).
 */
export interface ScenarioOf {
  root: string;
  uri: string;
  colors: boolean;
  callFrames: ReadonlyMap<string, string>;
}

/** A file's path: `uri` from the project's `root`, or already absolute (a definition outside it). */
const pathOf = (root: string, uri: string) =>
  uri.startsWith("/") || /^[A-Za-z]:\//.test(uri) ? uri : `${root}/${uri}`;

/**
 * A test step's text, whether it's a hook's, and its frame (none without `scenario`): a step's at
 * its line in the feature file, a hook's its definition's call's as recorded (else at its place).
 */
const stepAt = (
  query: Query,
  testStepId: string | undefined,
  scenario: ScenarioOf | undefined,
): { text: string; hook: boolean; frame?: StepFrame | CallFrame } => {
  const { text, location, sourceReference } = query.testStepOf(testStepId);
  const hook = location === undefined && sourceReference !== undefined;
  const at = location
    ? { uri: scenario?.uri, location }
    : { uri: sourceReference?.uri, location: sourceReference?.location };
  if (!scenario || at.uri === undefined || !at.location) {
    return { text, hook };
  }
  const { line, column = 1 } = at.location;
  const call = hook
    ? scenario.callFrames.get(placeKey(at.uri, line, column))
    : undefined;
  return {
    text,
    hook,
    frame:
      call === undefined
        ? { file: pathOf(scenario.root, at.uri), line, column }
        : { call },
  };
};

/**
 * `value` at `step`'s frame (a hook's error keeps its own frames); one that isn't an error: an
 * error with the step's text at its frame, it its cause.
 */
const failureOf = (
  failure: unknown,
  { text, hook, frame }: ReturnType<typeof stepAt>,
): Failure => {
  // A runtime's error (a run that crashed: a bug of its) is the plugin's.
  const value = shownError(failure);
  return isError(value)
    ? { value, ...(frame && !hook && "file" in frame && { frame }) }
    : { value: errorAt(text, frame, value) };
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

/** `run`'s outcome; `scenario` a scenario's run's (none for a BeforeAll or AfterAll run). */
export const outcomeOf = (
  { success, query }: Run,
  scenario?: ScenarioOf,
): Outcome => {
  const failures = [
    ...query
      .results()
      .filter(({ result }) => result.status === TestStepResultStatus.FAILED)
      .flatMap(({ result, testStepId }) => {
        const step = stepAt(query, testStepId, scenario);
        return failuresOf(result).map((value) => failureOf(value, step));
      }),
    ...failuresOf(query.testRunFinished()).map((value) =>
      failureOf(value, { text: pluginMessage("the run failed"), hook: false }),
    ),
  ];
  if (failures.length > 0) {
    return { failures };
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
    `${noted.result.status.toLowerCase()} ${step.hook ? "hook" : "step"}: ${step.text}`;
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
