// The types of `@lotun/vitest-cucumber`'s support code API: `defineSupport()`'s builder and
// `createExtension()`'s. Strongly typed: a step's arguments from its cucumber expression, the run's
// context from its maker's result, the World from its maker's (each `undefined` without it), an
// extension's World as it names it (`eb<World>()`), each parameter type's argument from its
// transformer; an extension's types under a key the editor doesn't offer, read back by `typeof`;
// whatever can't be known is `unknown`. Anywhere.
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
 * A project's support code functions (`defineSupport()`'s result): its World `W`, its parameter
 * types `PT` (name → argument type), its run's context `C`.
 */
export interface Support<W, PT = Record<never, never>, C = unknown> {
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

/** A parameter type's argument: its transformer's result, else the match itself (a string). */
type ArgumentOf<T> = unknown extends T ? string : T;

/**
 * `Name`, unless the builder has a parameter type of that name already (its own, an extension's,
 * a built-in one): `never`, the call refused.
 */
type NewName<Name extends string, PT> = Name extends
  keyof PT | keyof BuiltinParameterTypes
  ? never
  : Name;

// Declared only: an extension's types, read back by `typeof` (an extension's value, and a builder,
// offer nothing else in the editor).
declare const extensionTypes: unique symbol;

/**
 * An extension (`createExtension()`'s result): the World `W` it needs of a project, the parameter
 * types `PT` it adds (its own, and those of the extensions it extends: name → argument type).
 */
export interface Extension<W = unknown, PT = Record<never, never>> {
  readonly [extensionTypes]?: { world: W; parameterTypes: PT };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyExtension = Extension<any, any>;
/** The World an extension needs. */
type WorldOf<E> = E extends Extension<infer W, unknown> ? W : unknown;
/** The parameter types an extension adds. */
type TypesOf<E> = E extends Extension<unknown, infer PT> ? PT : never;

/** An extension whose World `W` has what it needs; else the call refused, saying so. */
type Fitting<W, E> = [W] extends [WorldOf<E>]
  ? E
  : E & { "the World lacks what the extension needs": WorldOf<E> };

/**
 * `defineSupport()`'s builder, once its context and World are known: its parameter types `PT` so
 * far. Each method returns the builder.
 */
export interface SupportStage<C, W, PT> {
  /** Defines a parameter type, its transformer given the World first. */
  parameterType<Name extends string, T = unknown>(
    name: Name & NewName<Name, PT>,
    definition: ParameterTypeDefinition<W, T>,
  ): SupportStage<C, W, PT & Record<Name, ArgumentOf<T>>>;
  /** Adds an extension (once, however many add it): its parameter types, steps and hooks. */
  extend<E extends AnyExtension>(
    extension: Fitting<W, E>,
  ): SupportStage<C, W, PT & TypesOf<E>>;
}

/**
 * What `defineSupport()`'s builder's `context` maker is given: the run's world parameters (the
 * `worldParameters` option's), `unknown`: the project casts them or checks them there.
 */
export interface ContextOptions {
  parameters: unknown;
}

/**
 * The run's context and each scenario's World, made together (one depends on the other): `context`
 * once per run (a worker's, a page's), given the world parameters, what every `BeforeAll` and
 * `AfterAll` hook and `world` get; `world` each scenario's, given the context. Each left out:
 * `undefined`.
 */
export interface SupportMakers<C, W> {
  context?: (options: ContextOptions) => C | Promise<C>;
  /**
   * `NoInfer`: the context's type is its maker's alone (none: `undefined`, a `world` reading it
   * refused).
   */
  world?: (context: NoInfer<Awaited<C>>) => W | Promise<W>;
}

/** `defineSupport()`'s builder (`sb`): called first with its makers, or not at all. */
export interface SupportBuilder extends SupportStage<
  undefined,
  undefined,
  Record<never, never>
> {
  <C = undefined, W = undefined>(
    makers: SupportMakers<C, W>,
  ): SupportStage<Awaited<C>, Awaited<W>, Record<never, never>>;
}

/**
 * `createExtension()`'s builder, once its World is known: its parameter types `PT` so far. Each
 * method returns the builder.
 */
export interface ExtensionStage<W, PT> {
  /** Defines a parameter type, its transformer given the World first. */
  parameterType<Name extends string, T = unknown>(
    name: Name & NewName<Name, PT>,
    definition: ParameterTypeDefinition<W, T>,
  ): ExtensionStage<W, PT & Record<Name, ArgumentOf<T>>>;
  /** Adds an extension with this one (once, however many add it). */
  extend<E extends AnyExtension>(
    extension: Fitting<W, E>,
  ): ExtensionStage<W, PT & TypesOf<E>>;
  /** Defines its steps and hooks: given the support's functions, typed by its World and types. */
  define(define: (support: Support<W, PT>) => void): ExtensionStage<W, PT>;
}

/**
 * `createExtension()`'s builder (`eb`): called first with the World it needs (`eb<World>()`), or
 * not at all.
 */
export interface ExtensionBuilder extends ExtensionStage<
  unknown,
  Record<never, never>
> {
  <W>(): ExtensionStage<W, Record<never, never>>;
}

/** `defineSupport`: its builder given to `define`, the support's functions its result. */
export type DefineSupport = <
  C = undefined,
  W = undefined,
  PT = Record<never, never>,
>(
  define?: (sb: SupportBuilder) => SupportStage<C, W, PT>,
) => Support<W, PT, C>;

/** `createExtension`: its builder given to `define` when a project adds it. */
export type CreateExtension = <W, PT>(
  define: (eb: ExtensionBuilder) => ExtensionStage<W, PT>,
) => Extension<W, PT>;

/**
 * What a project registers, once (`declare module "@lotun/vitest-cucumber"`): `support`, the type
 * of its `defineSupport()`'s result, which types the root's `Given`, `When`, … everywhere.
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface Register {}

/** The registered support's type, else a World and a context `unknown`, no parameter types. */
export type Registered = Register extends {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  support: infer S extends Support<any, any, any>;
}
  ? S
  : Support<unknown>;
