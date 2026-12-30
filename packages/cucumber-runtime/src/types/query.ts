// A cucumber run's messages, read once as they arrive, then looked up (`Query`, made by
// `../runner/results/runQuery.ts`'s `createRunQuery`): its results and their real errors, a step's text and
// Gherkin location, its attachments, its parameter types, and what the summary reads; and the
// support code's own (`SupportQuery`, `../runner/support/supportQuery.ts`), which every run's looks its
// definitions up in. Named after `@cucumber/query`, but only what the plugin needs. Anywhere.
import type {
  Attachment,
  Envelope,
  Hook,
  Location,
  ParameterType,
  PickleStep,
  SourceReference,
  Step,
  StepDefinition,
  Suggestion,
  TestRunFinished,
  TestStep,
  TestStepResult,
  UndefinedParameterType,
} from "@cucumber/messages";
import type { CurrentDefinition } from "./around.ts";

/** What a function threw, in a run: the real error, with the function. */
export interface RunFailure {
  /**
   * What the function threw, rejected with or passed its callback, or cucumber's own error (a
   * timeout, a wrong arity), or what the host gave for it (`TransformError`).
   */
  value: unknown;
  /**
   * What stopped the function before it failed: its code skipped its scenario or left it pending, or
   * the run was cancelled. The first one says so (that call's error, the cancel's reason); one after it
   * is what the code threw then. None of them failed anything. None: it failed.
   */
  stopped?: "skipped" | "pending" | "cancelled";
  /** The function; none for a crash of the run's, or a step cancelled before it began. */
  definition?: CurrentDefinition;
}

/** A finished test step's (or test run hook's) result. `testStepId` is set only for test steps. */
export interface Finished {
  result: TestStepResult;
  testStepId?: string;
  /**
   * What failed it or stopped it, in order (`RunFailure["stopped"]`); none for one that passed. Cucumber's
   * message has their text alone.
   */
  failures: readonly RunFailure[];
}

/** The support code's messages, read once, looked up by every run's query. */
export interface SupportQuery {
  /** Its messages, in order (`Runtime["supportMessages"]`). */
  envelopes(): readonly Envelope[];
  /** The parameter types its support code defines. */
  parameterTypes(): readonly ParameterType[];
  /** The parameter types its support code's expressions name but nobody defined. */
  undefinedParameterTypes(): readonly UndefinedParameterType[];
  /** A step definition, by id. */
  stepDefinition(id: string): StepDefinition | undefined;
  /** A hook, by id. */
  hook(id: string): Hook | undefined;
}

/** A run's query. The lists it gives are kept up to date: read, never written. */
export interface Query {
  /** The run's own messages, in order (not its context's, nor the support query's). */
  envelopes(): readonly Envelope[];
  /** Its finished test steps and test run hooks, in order. */
  results(): readonly Finished[];
  /** Its finished test steps (not its test run hooks), in order. */
  testStepResults(): readonly Finished[];
  /** Its attachments, in order. */
  attachments(): readonly Attachment[];
  /** The parameter types its support code defines. */
  parameterTypes(): readonly ParameterType[];
  /** The parameter types its support code's expressions name but nobody defined. */
  undefinedParameterTypes(): readonly UndefinedParameterType[];
  /** Its undefined steps' suggestions (their snippets), in order. */
  suggestions(): readonly Suggestion[];
  /** The test step `testStepId`, if its test case was read. */
  testStep(testStepId: string): TestStep | undefined;
  /** The Gherkin step a pickle step comes from (its keyword, its location). */
  stepOf(pickleStep: PickleStep): Step | undefined;
  /** A step definition, by id. */
  stepDefinition(id: string): StepDefinition | undefined;
  /** A hook, by id. */
  hook(id: string): Hook | undefined;
  /** The first undefined, pending or ambiguous result, if any. */
  firstUnexplained(): Finished | undefined;
  /** The run's `testRunFinished`, once it's read. */
  testRunFinished(): TestRunFinished | undefined;
  /** The failures behind `testRunFinished`'s `exception` (a run that crashed), else none. */
  testRunFailures(): readonly RunFailure[];
  /** The pickle step test step `testStepId` runs, if it's a step (not a hook). */
  pickleStepOf(testStepId: string | undefined): PickleStep | undefined;
  /**
   * A test step's text as the feature file reads (keyword included, an outline's with the example's
   * values) and its Gherkin location; a hook's, its kind and name as cucumber's formatters title it
   * (`Before`, `After (close the shop)`) and its definition's `sourceReference`.
   */
  testStepOf(testStepId: string | undefined): {
    text: string;
    location?: Location;
    sourceReference?: SourceReference;
  };
  /** The texts of the undefined steps (an outline's with its example's values). */
  undefinedStepTexts(): string[];
}
