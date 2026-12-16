// The types of `@lotun/vitest-cucumber`'s support code API (`defineSupport()`'s chain). Strongly
// typed: a step's arguments from its cucumber expression, the run's context from `.context()`'s
// function, the World from `.world()`'s (each `undefined` without it), each parameter type's from
// its transformer; whatever can't be known is `unknown`. Anywhere.
import type { DataTable, DocString } from "@lotun/cucumber-runtime";
import type {
  GherkinDocument,
  Pickle,
  PickleStep,
  TestStepResult,
} from "./@cucumber/messages.ts";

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
 * A project's support code methods (`defineSupport()`'s): its World `W`, its parameter types `PT`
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

/**
 * Parameter types' argument types, by name (exported: an inferred chain names it). A definition
 * without a transformer gives the match itself (inferred `unknown`: a string).
 */
export type ParameterArguments<PT> = {
  [Name in keyof PT]: unknown extends PT[Name] ? string : PT[Name];
};

/**
 * A step package's parameter types, for the World its transformers need: the object is written
 * `{ … } satisfies ParameterTypes<{ cart: Cart }>` (its shape kept, each transformer's World
 * typed), and given to `defineSupport().extend` as the package's `parameterTypes`.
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

/**
 * What a step package's methods need of the project's, each left out needing nothing: its World
 * (`unknown`: any project's), its parameter types (the built-in ones alone), its run's context
 * (`unknown`: with one or without).
 */
export interface SupportTypes {
  world?: unknown;
  parameterTypes?: Record<string, ParameterTypeDefinition<never, unknown>>;
  context?: unknown;
}

/**
 * Support code methods, by what they need: `Support<{ world: { cart: Cart }; parameterTypes:
 * typeof types; context: { db: Db } }>`, `Support` alone for any project.
 */
export type Support<T extends SupportTypes = Record<never, never>> = SupportOf<
  T extends { world: infer W } ? W : unknown,
  T["parameterTypes"] extends object
    ? ParameterTypesOf<T["parameterTypes"]>
    : Record<never, never>,
  T extends { context: infer C } ? C : unknown
>;

/**
 * What `defineSupport().context` is given: the run's world parameters (the `worldParameters`
 * option's), `unknown`: the project casts them or checks them there.
 */
export interface ContextOptions {
  parameters: unknown;
}

/**
 * What `defineSupport().extend` takes, for a support of context `C`, World `W` and parameter types
 * `PT`: parameter types `D` for that World (none of a name `PT` has), and steps, given the support
 * they make. Both optional; a step package is such an object. `D` is inferred from
 * `parameterTypes` alone (`NoInfer` in `steps`: steps typed for parameter types nobody defines are
 * refused, not taken for their definitions).
 */
export interface Extension<C, W, PT, D> {
  parameterTypes?: ParameterTypeDefinitions<W, D> &
    NoInfer<{ [Name in keyof D & keyof PT]: never }>;
  steps?: (
    support: SupportOf<W, PT & ParameterArguments<NoInfer<D>>, C>,
  ) => void;
}

/**
 * `defineSupport()`'s chain, each call inferred whole before the next (one object's functions are
 * inferred in two passes, the call checked between them: a function typed by hand, a step
 * package's, met what wasn't inferred yet). Each stage has the methods after it, none before:
 * `.context()`, `.world()`, `.extend()`, in that order.
 */
export interface ExtendableSupport<C, W, PT> extends SupportOf<W, PT, C> {
  /** Adds parameter types and steps (a step package's, the project's own); repeatable. */
  extend<D = Record<never, never>>(
    extension: Extension<C, W, PT, D>,
  ): ExtendableSupport<C, W, PT & ParameterArguments<D>>;
}

/** `defineSupport()` once its context is made (or without one): `.world()` next. */
export interface SupportBeforeWorld<C> extends ExtendableSupport<
  C,
  undefined,
  Record<never, never>
> {
  /** Makes each scenario's World, given the run's context. Without it, the World is `undefined`. */
  world<W>(
    make: (context: C) => W | Promise<W>,
  ): ExtendableSupport<C, Awaited<W>, Record<never, never>>;
}

/** What `defineSupport()` gives: `.context()` first. */
export interface SupportBeforeContext extends SupportBeforeWorld<undefined> {
  /**
   * Makes the run's context, once per run (a worker's, a page's), given the run's world
   * parameters: what every `BeforeAll` and `AfterAll` hook and `world` get, one object for the run.
   * Without it, the context is `undefined`.
   */
  context<C>(
    make: (options: ContextOptions) => C | Promise<C>,
  ): SupportBeforeWorld<Awaited<C>>;
}

/**
 * What a project registers, once (`declare module "@lotun/vitest-cucumber"`): `support`, the type
 * of its `defineSupport()` chain's last value, which types the root's `Given`, `When`, …
 * everywhere.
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
