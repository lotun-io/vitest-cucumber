// The types of `@lotun/vitest-cucumber`'s support code API (`defineSupport`). Strongly typed: a step's
// arguments from its cucumber expression, the run's context from `context`'s return, the World from
// `world`'s (each `undefined` without its function), each parameter type's from its transformer;
// whatever can't be known is `unknown`. Anywhere.
import type {
  GherkinDocument,
  Pickle,
  PickleStep,
  TestStepResult,
} from "@cucumber/messages";
import type { DataTable, DocString } from "@lotun/cucumber-runtime";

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

/** Each `{name}` of a literal expression: `PT[name]`, `unknown` if not one of them; `\{` skipped. */
type ExpressionArguments<
  S extends string,
  PT,
> = S extends `${infer Before}{${infer Name}}${infer Rest}`
  ? Before extends `${string}\\`
    ? ExpressionArguments<Rest, PT>
    : [
        Name extends keyof PT ? PT[Name] : unknown,
        ...ExpressionArguments<Rest, PT>,
      ]
  : [];

/** A step's pattern: a cucumber expression, or a regular expression. */
export type StepPattern = string | RegExp;

/** A literal cucumber expression's arguments; a RegExp's or a non-literal string's `unknown[]`. */
export type StepArguments<
  Pattern extends StepPattern,
  PT,
> = Pattern extends string
  ? string extends Pattern
    ? unknown[]
    : ExpressionArguments<Pattern, PT & BuiltinParameterTypes>
  : unknown[];

/** A step's or hook's outcome: nothing, or cucumber's `"pending"` or `"skipped"`. */
// `void`: a function without a `return` fits (cucumber's own types have it so).
// eslint-disable-next-line @typescript-eslint/no-invalid-void-type
export type Outcome = void | "pending" | "skipped";

/** A step's data table and doc string, each `undefined` when the step has none (it may have both). */
export interface StepData {
  dataTable: DataTable | undefined;
  docString: DocString | undefined;
}

/** A step's code: the World, the expression's arguments, then the step's `{ dataTable, docString }`. */
export type StepCode<
  W,
  Pattern extends StepPattern,
  PT,
> = Pattern extends string
  ? string extends Pattern
    ? (world: W, ...args: unknown[]) => Outcome | Promise<Outcome>
    : (
        world: W,
        ...args: [...StepArguments<Pattern, PT>, data: StepData]
      ) => Outcome | Promise<Outcome>
  : (world: W, ...args: unknown[]) => Outcome | Promise<Outcome>;

export interface DefineStep<W, PT> {
  <Pattern extends StepPattern>(
    pattern: Pattern,
    code: StepCode<W, Pattern, PT>,
  ): void;
}

/** What a `Before` hook gets after the World. */
export interface BeforeParameter {
  gherkinDocument: GherkinDocument;
  pickle: Pickle;
}

/** What an `After` hook gets after the World. */
export interface AfterParameter extends BeforeParameter {
  /** The scenario's worst result so far. None in a scenario without steps. */
  result?: TestStepResult;
  /**
   * What the scenario's last step threw, as cucumber gives it (none when that step was skipped
   * after a failing one).
   */
  error?: unknown;
}

/** What a `BeforeStep` hook gets after the World. */
export interface BeforeStepParameter extends BeforeParameter {
  pickleStep: PickleStep;
}

/** What an `AfterStep` hook gets after the World. */
export interface AfterStepParameter extends BeforeStepParameter {
  /** The step's result. None after a failing BeforeStep hook (the step never ran). */
  result?: TestStepResult;
  /** What the step threw, as cucumber gives it. */
  error?: unknown;
}

/** A `Before`, `After`, `BeforeStep` or `AfterStep` hook's options. */
export interface HookOptions {
  /** A Vitest tag expression (`@smoke && !@slow`): the scenarios it runs for (none: every one). */
  tags?: string;
}

/** A `Before`, `After`, `BeforeStep` or `AfterStep` hook's code: the World, then its parameter `P`. */
export type HookCode<W, P> = (
  world: W,
  parameter: P,
) => Outcome | Promise<Outcome>;
/** A `BeforeAll` or `AfterAll` hook's code: no World (they're no scenario's), the run's context. */
export type RunHookCode<C> = (context: C) => void | Promise<void>;

export interface DefineHook<W, P> {
  (code: HookCode<W, P>): void;
  (options: HookOptions, code: HookCode<W, P>): void;
}
export interface DefineRunHook<C> {
  (code: RunHookCode<C>): void;
}

// Declared only (no value): an API's World and parameter types, which TypeScript then compares as
// plain types (it compares the generic step functions loosely).
declare const worldType: unique symbol;
declare const parameterTypesType: unique symbol;

/**
 * A project's support code methods (`defineSupport`'s): its World `W`, its parameter types `PT`
 * (name → argument type), its run's context `C`.
 */
export interface SupportOf<W, PT = Record<never, never>, C = unknown> {
  readonly [worldType]?: W;
  readonly [parameterTypesType]?: PT;
  Given: DefineStep<W, PT>;
  When: DefineStep<W, PT>;
  Then: DefineStep<W, PT>;
  Before: DefineHook<W, BeforeParameter>;
  After: DefineHook<W, AfterParameter>;
  BeforeStep: DefineHook<W, BeforeStepParameter>;
  AfterStep: DefineHook<W, AfterStepParameter>;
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

/** Definitions, each typed by its argument type (TypeScript infers `PT` back from them). */
export type ParameterTypeDefinitions<W, PT> = {
  [Name in keyof PT]: ParameterTypeDefinition<W, PT[Name]>;
};

/** A definition without a transformer gives the match itself (inferred `unknown`: a string). */
export type Arguments<PT> = {
  [Name in keyof PT]: unknown extends PT[Name] ? string : PT[Name];
};

/**
 * A step package's parameter types, for the World its transformers need: the object is written
 * `{ … } satisfies ParameterTypes<{ cart: Cart }>` (its shape kept, each transformer's World
 * typed), and a project spreads it into `defineSupport`'s `parameterTypes`.
 */
export type ParameterTypes<W = unknown> = Record<
  string,
  ParameterTypeDefinition<W, unknown>
>;

/** The argument types of a definitions object (a step package's `ParameterTypes`). */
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

/**
 * What `defineSupport`'s `context` is given: the run's world parameters (the `worldParameters`
 * option's), typed `WP` where `context`'s argument is annotated (`ContextOptions<{ baseUrl: string }>`):
 * nothing checks them against the option.
 */
export interface ContextOptions<WP = unknown> {
  parameters: WP;
}

export interface SupportOptions<WP, C, W, PT> {
  /**
   * Makes the run's context, once per run (a worker's, a page's), given the run's world
   * parameters: what every `BeforeAll` and `AfterAll` hook and `world` get, one object for the run.
   * Without it, the context is `undefined`.
   */
  context?: (options: ContextOptions<WP>) => C | Promise<C>;
  /** Makes each scenario's World, given the run's context. Without it, the World is `undefined`. */
  world?: (context: NoInfer<Awaited<C>>) => W | Promise<W>;
  /** The parameter types, each a transformer's result (the World from `world`). */
  parameterTypes?: ParameterTypeDefinitions<NoInfer<Awaited<W>>, PT>;
}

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
