// The types of `@lotun/vitest-cucumber`'s support code API (`defineSupport`). Strongly typed: a step's
// arguments from its cucumber expression, the run's context from `context`'s return, the World from
// `world`'s (each `undefined` without its function), each parameter type's from its transformer;
// whatever can't be known is `unknown`. Checked in `tmp/api-types/` (the
// spikes of 2026-12-02; `notes/rewrite.md`). Anywhere.
import type {
  GherkinDocument,
  Pickle,
  PickleStep,
  TestStepResult,
} from "@cucumber/messages";
import type { DataTable } from "@lotun/cucumber-runtime";

/** Cucumber expressions' built-in parameter types (`@cucumber/cucumber-expressions` 20.2.0). */
export interface BuiltinParameterTypes {
  int: number;
  float: number;
  double: number;
  byte: number;
  short: number;
  long: number;
  biginteger: bigint;
  bigdecimal: string;
  word: string;
  string: string;
  "": string;
}

/** Each `{name}` of a literal expression: `P[name]`, `unknown` if not one of them; `\{` skipped. */
type ExpressionArguments<
  S extends string,
  P,
> = S extends `${infer Before}{${infer Name}}${infer Rest}`
  ? Before extends `${string}\\`
    ? ExpressionArguments<Rest, P>
    : [
        Name extends keyof P ? P[Name] : unknown,
        ...ExpressionArguments<Rest, P>,
      ]
  : [];

/** A step's pattern: a cucumber expression, or a regular expression. */
export type StepPattern = string | RegExp;

/** A literal cucumber expression's arguments; a RegExp's or a non-literal string's `unknown[]`. */
export type StepArguments<
  Pattern extends StepPattern,
  P,
> = Pattern extends string
  ? string extends Pattern
    ? unknown[]
    : ExpressionArguments<Pattern, P & BuiltinParameterTypes>
  : unknown[];

/** A step's or hook's outcome: nothing, or cucumber's `"pending"` or `"skipped"`. */
// `void`: a function without a `return` fits (cucumber's own types have it so).
// eslint-disable-next-line @typescript-eslint/no-invalid-void-type
export type Outcome = void | "pending" | "skipped";

/** A step's data table and doc string, each `undefined` when the step has none (it may have both). */
export interface StepData {
  dataTable: DataTable | undefined;
  docString: string | undefined;
}

/** A step's code: the World, the expression's arguments, then the step's `{ dataTable, docString }`. */
export type StepCode<W, Pattern extends StepPattern, P> = Pattern extends string
  ? string extends Pattern
    ? (world: W, ...args: unknown[]) => Outcome | Promise<Outcome>
    : (
        world: W,
        ...args: [...StepArguments<Pattern, P>, data: StepData]
      ) => Outcome | Promise<Outcome>
  : (world: W, ...args: unknown[]) => Outcome | Promise<Outcome>;

export interface StepOptions {
  /** The step's own timeout, in milliseconds (else Vitest's test timeout bounds its scenario). */
  timeout?: number;
}

export interface DefineStep<W, P> {
  <Pattern extends StepPattern>(
    pattern: Pattern,
    code: StepCode<W, Pattern, P>,
  ): void;
  <Pattern extends StepPattern>(
    pattern: Pattern,
    options: StepOptions,
    code: StepCode<W, Pattern, P>,
  ): void;
}

/** What a `Before` or `After` hook gets after the World. */
export interface ScenarioHookParameter {
  gherkinDocument: GherkinDocument;
  pickle: Pickle;
  /** An After hook's: the scenario's worst result so far. */
  result?: TestStepResult;
  /**
   * An After hook's: what the scenario's last step threw, as cucumber gives it (none when that step
   * was skipped after a failing one).
   */
  error?: unknown;
  testCaseStartedId: string;
}

/** What a `BeforeStep` or `AfterStep` hook gets after the World. */
export interface StepHookParameter {
  gherkinDocument: GherkinDocument;
  pickle: Pickle;
  pickleStep: PickleStep;
  result: TestStepResult;
  error?: unknown;
  testCaseStartedId: string;
  testStepId: string;
}

export interface ScenarioHookOptions {
  name?: string;
  /** A Vitest tag expression (`@smoke && !@slow`). */
  tags?: string;
  timeout?: number;
}
export interface StepHookOptions {
  /** A Vitest tag expression (`@smoke && !@slow`). */
  tags?: string;
  timeout?: number;
}
export interface RunHookOptions {
  name?: string;
  timeout?: number;
}

export type ScenarioHookCode<W> = (
  world: W,
  parameter: ScenarioHookParameter,
) => Outcome | Promise<Outcome>;
export type StepHookCode<W> = (
  world: W,
  parameter: StepHookParameter,
) => Outcome | Promise<Outcome>;
/** A `BeforeAll` or `AfterAll` hook's code: no World (they're no scenario's), the run's context. */
export type RunHookCode<C> = (context: C) => void | Promise<void>;

export interface DefineScenarioHook<W> {
  (code: ScenarioHookCode<W>): void;
  /** `tags`: a Vitest tag expression (`@smoke && !@slow`). */
  (
    tagsOrOptions: string | ScenarioHookOptions,
    code: ScenarioHookCode<W>,
  ): void;
}
export interface DefineStepHook<W> {
  (code: StepHookCode<W>): void;
  /** `tags`: a Vitest tag expression (`@smoke && !@slow`). */
  (tagsOrOptions: string | StepHookOptions, code: StepHookCode<W>): void;
}
export interface DefineRunHook<C> {
  (code: RunHookCode<C>): void;
  (options: RunHookOptions, code: RunHookCode<C>): void;
}

// Declared only (no value): an API's World and parameter types, which TypeScript then compares as
// plain types (it compares the generic step functions loosely).
declare const worldType: unique symbol;
declare const parameterTypesType: unique symbol;

/**
 * A project's support code methods (`defineSupport`'s): its World `W`, its parameter types `P`
 * (name → argument type), its run's context `C`.
 */
export interface SupportOf<W, P = Record<never, never>, C = unknown> {
  readonly [worldType]?: W;
  readonly [parameterTypesType]?: P;
  Given: DefineStep<W, P>;
  When: DefineStep<W, P>;
  Then: DefineStep<W, P>;
  Before: DefineScenarioHook<W>;
  After: DefineScenarioHook<W>;
  BeforeStep: DefineStepHook<W>;
  AfterStep: DefineStepHook<W>;
  BeforeAll: DefineRunHook<C>;
  AfterAll: DefineRunHook<C>;
}

export interface ParameterTypeDefinition<W, T> {
  regexp: RegExp | string | readonly RegExp[] | readonly string[];
  /** The World first, as a step's code gets it, then the match's groups. */
  transformer?: (world: W, ...match: string[]) => T | Promise<T>;
  useForSnippets?: boolean;
  preferForRegexpMatch?: boolean;
}

/** Definitions, each typed by its argument type (TypeScript infers `P` back from them). */
export type ParameterTypeDefinitions<W, P> = {
  [Name in keyof P]: ParameterTypeDefinition<W, P[Name]>;
};

/** A definition without a transformer gives the match itself (inferred `unknown`: a string). */
export type Arguments<P> = {
  [Name in keyof P]: unknown extends P[Name] ? string : P[Name];
};

/** The argument types of a definitions object (a package's, `defineParameterTypes`'). */
export type ParameterTypesOf<D> = {
  [Name in keyof D]: D[Name] extends {
    transformer: (world: never, ...match: string[]) => infer R;
  }
    ? Awaited<R>
    : string;
};

/** What a step package's methods need of the project's: its World, its parameter types, its run's context. */
export interface SupportTypes {
  world: unknown;
  parameterTypes?: Record<string, ParameterTypeDefinition<never, unknown>>;
  /** The run's context, its `BeforeAll` and `AfterAll` hooks' (none: `unknown`). */
  context?: unknown;
}

/**
 * Support code methods, by what they need:
 * `Support<{ world: { cart: Cart }; parameterTypes: typeof types; context: { db: Db } }>`.
 */
export type Support<T extends SupportTypes> = SupportOf<
  T["world"],
  T["parameterTypes"] extends object
    ? ParameterTypesOf<T["parameterTypes"]>
    : Record<never, never>,
  T extends { context: infer C } ? C : unknown
>;

export interface SupportOptions<Parameters, C, W, P> {
  /**
   * Support code written for other libraries, run as theirs (node mode; browser mode and Storybook
   * ignore it): `["@cucumber/cucumber"]`, cucumber's `Given`, hooks, … recorded with the plugin's,
   * in one order. Read before the support code runs, from the support files' text: written as a
   * literal, in a file the `import` option lists.
   */
  compatibility?: readonly "@cucumber/cucumber"[];
  /**
   * Makes the run's context, once per run (a worker's, a page's), given the run's world
   * parameters: what every `BeforeAll` and `AfterAll` hook and `world` get, one object for the run.
   * Without it, the context is `undefined`.
   */
  context?: (options: { parameters: Parameters }) => C | Promise<C>;
  /** Makes each scenario's World, given the run's context. Without it, the World is `undefined`. */
  world?: (context: NoInfer<Awaited<C>>) => W | Promise<W>;
  /** The parameter types, each a transformer's result (the World from `world`). */
  parameterTypes?: ParameterTypeDefinitions<NoInfer<Awaited<W>>, P>;
}

/** A package's parameter types as a project takes them: an unannotated World is `unknown`. */
export type DefinedParameterTypes<D> = {
  [Name in keyof D]: D[Name] extends {
    transformer: (world: infer W, ...match: string[]) => infer R;
  }
    ? Omit<D[Name], "transformer"> & {
        transformer: (
          world: [W] extends [never] ? unknown : W,
          ...match: string[]
        ) => R;
      }
    : D[Name];
};

/**
 * What a project registers, once (`declare module "@lotun/vitest-cucumber"`): `support`, the type of
 * its `defineSupport`'s result, which types the root's `Given`, `When`, … everywhere.
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface Register {}

/** The registered support's type, else a World and a context `unknown`, no parameter types. */
export type Registered = Register extends {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  support: infer S extends SupportOf<any, any, any>;
}
  ? S
  : SupportOf<unknown>;
