// What a host wraps a definition's code in, per run (`runScenario`'s `aroundStep`,
// `aroundCaseHook`, `aroundStepHook`; `beforeAll`'s and `afterAll`'s `aroundRunHook`), and what
// each gets of the code it wraps: a step of a host's own report, a span. The rules (the code's
// outcome is the result, whatever the around does): `../runner/around.ts`. Anywhere.
import type {
  Hook,
  Pickle,
  PickleStep,
  SourceReference,
  StepDefinition,
} from "@cucumber/messages";

/**
 * Runs a definition's code (`run`) inside the host's own. `run` runs it once (a second call gives
 * the same promise), with all the runtime puts around it (its scope, its timeout, the abort,
 * uncaught errors): it resolves if the code passed, or returned `"pending"` or `"skipped"`, and
 * rejects with its failure as it is (what it threw or rejected with, the timeout's error, the
 * abort's reason). The around itself isn't timed.
 */
export type Around<Info> = (
  info: Info,
  run: () => Promise<void>,
) => Promise<void>;

/** A Gherkin step's code (`aroundStep`). */
export interface StepInfo {
  /** The step as the feature file reads it, its keyword first: `When I add an apple`. */
  text: string;
  /** Its keyword as written: `When `. */
  keyword: string;
  pickleStep: PickleStep;
  /** Its scenario. */
  pickle: Pickle;
  /** The step definition it matched. */
  stepDefinition: StepDefinition;
  /** Its test step's id: the run's query has its result once the around settled. */
  testStepId: string;
  testCaseStartedId: string;
}

/** A `Before` or `After` hook's code (`aroundCaseHook`). */
export interface CaseHookInfo {
  kind: "Before" | "After";
  /** Its message: its name, tag expression and place. */
  hook: Hook;
  pickle: Pickle;
  testStepId: string;
  testCaseStartedId: string;
}

/** A `BeforeStep` or `AfterStep` hook's code (`aroundStepHook`): no message of its own (core has none). */
export interface StepHookInfo {
  kind: "BeforeStep" | "AfterStep";
  /** Its tag expression, as written, if it has one. */
  tagExpression?: string;
  /** Where it was defined. */
  sourceReference: SourceReference;
  /** The step it runs for. */
  pickleStep: PickleStep;
  pickle: Pickle;
  /** Its step's test step's id. */
  testStepId: string;
  testCaseStartedId: string;
}
