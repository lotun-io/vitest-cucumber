// What a host wraps a definition's code in, per run (its `around`: `runScenario`'s for its steps and
// hooks, `beforeAll`'s and `afterAll`'s for theirs), and what it gets of the code it wraps, told apart
// by `kind`: a step of a host's own report, a span; the code a run starts,
// what its around gets, or, for the code no around wraps, a parameter type's transformer making a
// step's argument, a maker making the World or the run's context, or the host's own code
// (`CurrentDefinition`: `BeforeDefinition`'s, `./run.ts`). The rules (the code's outcome is the
// result, whatever the around does): `../runner/code/around.ts`. Anywhere.
import type {
  Hook,
  Pickle,
  PickleStep,
  SourceReference,
  StepDefinition,
} from "@cucumber/messages";
import type { RunHookTarget } from "./convention.ts";

/**
 * Runs a definition's code (`run`) inside the host's own. `run` runs it once (a second call gives
 * the same promise), with all the runtime puts around it (its scope, its timeout, the abort,
 * uncaught errors): it resolves if the code passed, or returned `"pending"` or `"skipped"`, and
 * rejects with its failure as it is (what it threw or rejected with, the timeout's error, the
 * cancel's reason). The around itself isn't timed. One of a kind it has nothing for gives `run()` back.
 */
export type Around<Info> = (
  info: Info,
  run: () => Promise<void>,
) => Promise<void>;

/** A Gherkin step's code. */
export interface StepInfo {
  /** Not its keyword (that's `keyword`): `Given`, `When` and `Then` are one function. */
  kind: "Step";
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

/** A `Before` or `After` hook's code. */
export interface CaseHookInfo {
  kind: "Before" | "After";
  /** Its message: its name, tag expression and place. */
  hook: Hook;
  pickle: Pickle;
  testStepId: string;
  testCaseStartedId: string;
}

/** A `BeforeStep` or `AfterStep` hook's code: no message of its own (core has none). */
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

/** What a scenario's `around` wraps (`runScenario`'s): each step's and hook's code. */
export type ScenarioInfo = StepInfo | CaseHookInfo | StepHookInfo;

/**
 * A BeforeAll or AfterAll hook, as `Runtime["beforeAll"]`'s and `["afterAll"]`'s
 * predicate sees it too.
 */
export interface RunHookInfo {
  kind: "BeforeAll" | "AfterAll";
  name: string | undefined;
  on: RunHookTarget;
  /** Its message: its id and place. */
  hook: Hook;
}

/**
 * A parameter type's transformer making an argument of a step (no around: it runs as the step's
 * arguments are made, before the step's own code).
 */
export interface ParameterTypeInfo {
  kind: "ParameterType";
  /** Its name: `{color}`'s `color` (none for a regular expression's group without one). */
  name: string | undefined;
  /** The text it transforms, as the step matched it: `red`. */
  text: string | undefined;
  /** Where it was defined; none for a built-in (`{int}`) or a host's own. */
  sourceReference?: SourceReference;
  /** The step whose argument it makes. */
  step: StepInfo;
}

/**
 * A builder's maker making its World (`World`, `makeWorld`: a scenario's, before its hooks) or its
 * context (`Context`, `makeContext`: once a run, as the first that needs it asks). No around.
 */
export interface SettingInfo {
  kind: "World" | "Context";
  /**
   * Its call's place (`makeWorld`, `setWorldConstructor`, `makeContext`); none for the run's settings' own (a preset's, a host's).
   */
  sourceReference?: SourceReference;
}

/** The host's own code (`Runtime["runHostCode"]`): `name`, what its timeout calls it. */
export interface HostCodeInfo {
  kind: "Host";
  name: string;
}

/**
 * The code the runtime starts (`BeforeDefinition`, `./run.ts`), told apart by `kind`: a step or
 * hook, what an around of its kind gets; a parameter type's transformer; a maker; the host's own.
 */
export type CurrentDefinition =
  ScenarioInfo | RunHookInfo | ParameterTypeInfo | SettingInfo | HostCodeInfo;
