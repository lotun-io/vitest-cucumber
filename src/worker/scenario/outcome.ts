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
  type Location,
  TestStepResultStatus,
} from "@cucumber/messages";
import type { Query, Run } from "@lotun/cucumber-runtime";
import { internalMessage, pluginMessage } from "../../utils/errors.ts";
import { isError } from "../../utils/errorTree.ts";
import type { Failure } from "../errors/serializedErrors.ts";
import { shownError } from "../errors/shownError.ts";
import { type CallFrame, errorAt, type StepFrame } from "../errors/stacks.ts";
import { placeKey } from "../platform/locate.ts";
import { summaryOf } from "../summary/summary.ts";

/** What a run's outcome asks of its test: to fail, to be skipped (with a note), or nothing. */
export type RunOutcome =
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

/** A frame at `location`, a line of the scenario's feature file. */
export const stepFrame = (
  { root, uri }: Pick<ScenarioOf, "root" | "uri">,
  { line, column = 1 }: Location,
): StepFrame => ({ file: pathOf(root, uri), line, column });

/**
 * A definition's frame, at `location` in support file `uri`: its call's as recorded
 * (`callFrames`), else at its place.
 */
export const definitionFrame = (
  { root, callFrames }: Pick<ScenarioOf, "root" | "callFrames">,
  uri: string,
  { line, column = 1 }: Location,
): StepFrame | CallFrame => {
  const call = callFrames.get(placeKey(uri, line, column));
  return call === undefined
    ? { file: pathOf(root, uri), line, column }
    : { call };
};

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
 * A step's or hook's thrown value as the plugin shows it: a runtime's error the plugin's (a run that
 * crashed: a bug of its), an error as it is, any other value an error with the step's text (at its
 * frame, if given), the value its cause. An error from another realm is one too (`isError`), so
 * an object. Every host's (Storybook's step panel's too).
 */
export const shownFailure = (
  thrown: unknown,
  { text, frame }: { text: string; frame?: StepFrame | CallFrame | undefined },
): object => {
  const value = shownError(thrown);
  return isError(value) ? value : errorAt(text, frame, value);
};

/**
 * `failure` as the plugin shows it (`shownFailure`), at `step`'s frame: an error keeps its own
 * frames, a step's line put first by the host (`frame`; a hook's error none); a value made an
 * error has its frame already. Whether it's an error is the thrown value's own (`shownError`
 * makes an error only of one).
 */
const failureOf = (
  failure: unknown,
  step: ReturnType<typeof stepAt>,
): Failure => {
  const { hook, frame } = step;
  const value = shownFailure(failure, step);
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

/** `run`'s outcome; `scenario` a scenario's run's (none for a BeforeAll or AfterAll run). */
export const outcomeOf = (
  { success, query }: Run,
  scenario?: ScenarioOf,
): RunOutcome => {
  const failures = [
    ...query
      .results()
      .filter(({ result }) => result.status === TestStepResultStatus.FAILED)
      .flatMap(({ testStepId, failures: errors }) => {
        const step = stepAt(query, testStepId, scenario);
        return errors.map((value) => failureOf(value, step));
      }),
    ...query.testRunFailures().map((value) =>
      failureOf(value, {
        text: pluginMessage("the run failed"),
        hook: false,
      }),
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
