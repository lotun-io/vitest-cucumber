// The types of `@lotun/vitest-cucumber`'s support code API: one builder for `defineSupport()` and
// `createExtension()`, in stages, each call taking away what may not follow it (`.extend()`s, then
// `defineSupport`'s own `.timeouts()`, then
// `.context()`, then `.world()`, then `.parameterType()`s, then `.define()`s: each stage the next
// one's methods and its own). `.extend({ name:
// extension, … })` names what a builder extends, for its makers alone: `.context()`'s
// `extensions.<name>` that extension's context, `.world()`'s its World. Each builder's code gets
// its own objects alone (`world`, a run hook's `context`: an extension's its own, the support's the
// user's; `unknown` before or without its `.world()`, `.context()`, as the run time gives
// `undefined`); a step's `{ world, scenario, step }` then its expression's arguments, typed
// by its builder's parameter types and those of what it extends, at any depth (an extension's type
// carries them); a hook's `{ world, scenario }`, with `step` where it's a step's, and what ended's
// `result`; a transformer's
// `{ world }` its own builder's. An extension's and a stage's types under keys the editor doesn't offer, read back by
// `typeof`; whatever can't be known is `unknown`. Every hook, maker and transformer may have a limit
// of its own (`timeout`, `Timed`; a step's, `StepOptions`, outside what its
// scenario's steps share), and every piece of code gets
// its own `signal` (`Signaled`). Anywhere.
import type { DataTable, DocString } from "@lotun/cucumber-runtime";
import type {
  GherkinDocument,
  Pickle,
  PickleStep,
  TestStepResultStatus,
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

/** No parameter types. */
export type NoParameterTypes = Record<never, never>;

// Declared only (no value): an extension's types, read back by `typeof` (an extension's value
// offers nothing in the editor).
declare const extensionTypes: unique symbol;

/**
 * An extension (`createExtension()`'s result): its own context `C` and World `W`, and its parameter
 * types `PT` with those of what it extends (cucumber's registry is the support code's, one: a
 * step's text reaches every parameter type reached).
 */
export interface Extension<C = unknown, W = unknown, PT = NoParameterTypes> {
  readonly [extensionTypes]?: { context: C; world: W; parameterTypes: PT };
}

/** Any extension. */
export type AnyExtension = Extension<unknown, unknown, unknown>;
/** An extension's World. */
type WorldOf<E> = E extends Extension<unknown, infer W, unknown> ? W : never;
/** An extension's context. */
type ContextOf<E> = E extends Extension<infer C, unknown, unknown> ? C : never;
/** An extension's parameter types. */
type TypesOf<E> = E extends Extension<unknown, unknown, infer PT> ? PT : never;

/** No extensions: a builder that names none. */
export type NoExtensions = Record<never, never>;

/**
 * What a `.world()` maker gets of what its builder extends (`N`, name → extension): each one's
 * World (its `.world()`'s, `undefined` without one: its type `unknown`).
 */
export type ExtensionWorlds<N> = {
  readonly [Name in keyof N]: WorldOf<N[Name]>;
};

/** What a `.context()` maker gets of what its builder extends: each one's context. */
export type ExtensionContexts<N> = {
  readonly [Name in keyof N]: ContextOf<N[Name]>;
};

/** A union's members as one intersection. */
type Intersection<U> = (
  U extends unknown ? (member: U) => void : never
) extends (all: infer I) => void
  ? I
  : never;

/** The parameter types of every extension of `E` (name → extension), together. */
type TypesOfEach<E> = Intersection<
  { [Name in keyof E]: TypesOf<E[Name]> }[keyof E]
>;

/** `E`, each name its builder has already (`N`'s) refused (`never`). */
type NewNames<E, N> = E & { [Name in keyof E & keyof N]: never };

/** What every piece of code gets in its first argument: its own signal. */
export interface Signaled {
  /**
   * Aborted when this code runs out of its time, never once it's done. A cancelled run aborts it too,
   * but not a `BeforeAll`, `AfterStep`, `After` or `AfterAll` hook's, nor a context's maker's.
   */
  signal: AbortSignal;
}

/** What every hook, maker and parameter type (its transformer) may set. */
export interface Timed {
  /**
   * Its own limit instead of Vitest's `hookTimeout`: milliseconds (`0`: none of its own; inside a
   * scenario it then shares the scenario's `testTimeout`), or the name of a Vitest tag, whose
   * `timeout` it takes (no such tag, or one without a `timeout`, is an error).
   */
  timeout?: number | string;
}

/**
 * The scenario a step or hook runs for: cucumber's own data of it, a copy of the user's (writing to it
 * changes nothing of the run), and what ends it early.
 */
export interface Scenario {
  /** The scenario as it runs: its name, the tags that apply to it, its steps. */
  pickle: Pickle;
  /** Its feature file, as written. */
  gherkinDocument: GherkinDocument;
  /**
   * Skips the rest of the scenario, from here: it throws, so nothing after it runs. `AfterStep` and
   * `After` hooks still do. `reason` is shown with the skipped test.
   */
  skip: (reason?: string) => never;
  /**
   * The same for what isn't written yet: the scenario is pending, which fails it unless `strict` is
   * `false`. `reason` is shown with the step.
   */
  pending: (reason?: string) => never;
}

/** The step a step's code, or a `BeforeStep` or `AfterStep` hook, runs for. */
export interface Step {
  /** Cucumber's own data of it: one of the scenario's `pickle.steps`. */
  pickle: PickleStep;
  /** Its data table, if it has one. */
  dataTable: DataTable | undefined;
  /** Its doc string, if it has one (it may have both). */
  docString: DocString | undefined;
}

/** How a scenario (an `After` hook's) or a step (an `AfterStep` hook's) ended. */
export interface Result {
  /** One of `Status`'s: the step's, or the worst of the scenario's steps and hooks so far. */
  status: TestStepResultStatus;
  /**
   * What was thrown, in order; none if it passed. The scenario's: its steps', hooks', parameter types'
   * and World makers'. An error as it was thrown; a thrown value that isn't one is an `Error`
   * `Thrown value: …` with its text, the value its `cause`.
   *
   * It has errors without having failed too (ask `status`): what stopped a step or hook is the `Error`
   * `scenario skipped`, `scenario pending` or `scenario cancelled`, its `cause` the reason, before
   * anything its code threw after that.
   */
  errors: Error[];
}

/** A step's first argument: its builder's World, the scenario, the step. */
export interface StepParameter<W> extends Signaled {
  world: W;
  scenario: Scenario;
  step: Step;
}

/** A step's code: its one object, then the expression's arguments. A promise it returns is awaited. */
export type StepCode<W, Pattern extends StepPattern, PT> = (
  parameter: StepParameter<W>,
  ...args: StepArguments<Pattern, PT>
) => unknown;

/** A step's options. */
export interface StepOptions {
  /**
   * Its own limit, instead of its share of the time its scenario's steps have together (Vitest's
   * `testTimeout`, or the scenario's tag's `timeout`): milliseconds (`0`: none of its own, it
   * shares), or the name of a Vitest tag, whose `timeout` it takes (no such tag, or
   * one without a `timeout`, is an error).
   */
  timeout?: number | string;
}

export interface DefineStep<W, PT> {
  <Pattern extends StepPattern>(
    pattern: Pattern,
    code: StepCode<W, Pattern, PT>,
  ): void;
  <Pattern extends StepPattern>(
    pattern: Pattern,
    options: StepOptions,
    code: StepCode<W, Pattern, PT>,
  ): void;
}

/** What a `Before` hook gets with its `world`. */
export interface BeforeParameter {
  scenario: Scenario;
}

/** What an `After` hook gets with its `world`. */
export interface AfterParameter {
  scenario: Scenario;
  /** The scenario's, so far. */
  result: Result;
}

/** What a `BeforeStep` hook gets with its `world`. */
export interface BeforeStepParameter {
  scenario: Scenario;
  step: Step;
}

/** What an `AfterStep` hook gets with its `world`. */
export interface AfterStepParameter {
  scenario: Scenario;
  step: Step;
  /** The step's. None after a BeforeStep hook that failed or skipped it (it never ran). */
  result?: Result;
}

/** A hook's one argument: its builder's World, its kind's parameter `P`. */
export type HookParameter<W, P> = P & { world: W } & Signaled;

/** A `Before`, `After`, `BeforeStep` or `AfterStep` hook's options. */
export interface HookOptions extends Timed {
  /** A Vitest tag expression (`@smoke && !@slow`): the scenarios it runs for (none: every one). */
  tags?: string;
}

/** A `Before`, `After`, `BeforeStep` or `AfterStep` hook's code: its one object. A promise it returns is awaited. */
export type HookCode<W, P> = (parameter: HookParameter<W, P>) => unknown;

export interface DefineHook<W, P> {
  (code: HookCode<W, P>): void;
  (options: HookOptions, code: HookCode<W, P>): void;
}

/** A `BeforeAll` or `AfterAll` hook's one argument: its builder's context. */
export interface RunHookParameter<C> extends Signaled {
  context: C;
}

/** A `BeforeAll` or `AfterAll` hook's code: no World (they're no scenario's). */
export type RunHookCode<C> = (parameter: RunHookParameter<C>) => unknown;

export interface DefineRunHook<C> {
  (code: RunHookCode<C>): void;
  (options: Timed, code: RunHookCode<C>): void;
}

/**
 * A builder's support code functions (`.define()`'s, `defineSupport()`'s result): its context `C`,
 * World `W`, its parameter types `PT` (name → argument type).
 */
export interface Support<C = unknown, W = unknown, PT = NoParameterTypes> {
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

/** A transformer's first argument: its own builder's World. */
export interface TransformerParameter<W> extends Signaled {
  world: W;
}

/** A parameter type's transformer: its builder's `{ world, signal }` first, then the match's groups. */
export type TransformerCode<W, T> = (
  parameter: TransformerParameter<W>,
  ...match: string[]
) => T | Promise<T>;

/** A parameter type's options: what it matches, its transformer's `timeout`. */
export interface ParameterTypeOptions extends Timed {
  regexp: RegExp | string | readonly RegExp[] | readonly string[];
  useForSnippets?: boolean;
  preferForRegexpMatch?: boolean;
}

/**
 * `Name`, unless the builder reaches a parameter type of that name already (its own, an
 * extension's, a built-in one): `never`, the call refused.
 */
type NewName<Name extends string, PT> = Name extends
  keyof PT | keyof BuiltinParameterTypes
  ? never
  : Name;

/**
 * What a `.context()` maker gets: the world parameters (`unknown`: cast or check them there), what
 * its builder extends by its names.
 */
export interface ContextOptions<N> extends Signaled {
  parameters: unknown;
  extensions: ExtensionContexts<N>;
}

/** What a `.world()` maker gets: its builder's context, what it extends by its names. */
export interface WorldOptions<C, N> extends Signaled {
  context: C;
  extensions: ExtensionWorlds<N>;
}

/** `.context()`'s maker: once per run (a worker's, a page's). */
export type ContextMaker<N, P> = (options: ContextOptions<N>) => P | Promise<P>;

/** `.world()`'s maker: each scenario's. */
export type WorldMaker<C, N, P> = (
  options: WorldOptions<C, N>,
) => P | Promise<P>;

// Declared only: a stage's types, which `createExtension` and `defineSupport` read back.
declare const stageTypes: unique symbol;

/** What every stage carries: its context, World, parameter types. */
export interface Staged<C, W, PT> {
  readonly [stageTypes]?: { context: C; world: W; parameterTypes: PT };
}

/** After a `.define()`: definitions alone. */
export interface DefineStage<C, W, N, PT> extends Staged<C, W, PT> {
  /** Its steps and hooks: given the builder's functions. */
  define(
    define: (support: Support<C, W, PT>) => void,
  ): DefineStage<C, W, N, PT>;
}

/** After `.world()` or a `.parameterType()`: parameter types and definitions alone. */
export interface TypesStage<C, W, N, PT> extends DefineStage<C, W, N, PT> {
  /**
   * A parameter type: its name, its options, its transformer, given this builder's `{ world }`
   * first. A step's argument of it is the transformer's result (none: the match itself, a string).
   */
  parameterType<Name extends string, T = string>(
    name: Name & NewName<Name, PT>,
    options: ParameterTypeOptions,
    transformer?: TransformerCode<W, T>,
  ): TypesStage<C, W, N, PT & Record<Name, T>>;
}

/** After `.context()`: no more `.extend()` or `.context()`. */
export interface ContextStage<C, W, N, PT> extends TypesStage<C, W, N, PT> {
  /** The builder's World, made each scenario. */
  world<P>(make: WorldMaker<C, N, P>): TypesStage<C, Awaited<P>, N, PT>;
  world<P>(
    options: Timed,
    make: WorldMaker<C, N, P>,
  ): TypesStage<C, Awaited<P>, N, PT>;
}

/** After `.timeouts()`: no more `.extend()`. */
export interface MakersStage<C, W, N, PT> extends ContextStage<C, W, N, PT> {
  /** The builder's context, made once per run. */
  context<P>(make: ContextMaker<N, P>): ContextStage<Awaited<P>, W, N, PT>;
  context<P>(
    options: Timed,
    make: ContextMaker<N, P>,
  ): ContextStage<Awaited<P>, W, N, PT>;
}

/** The builder's start, and after an `.extend()`: every method. */
export interface ExtendStage<C, W, N, PT> extends MakersStage<C, W, N, PT> {
  /**
   * Extends extensions, each by its name (each added once, however many extend it): their
   * parameter types; their objects for this builder's makers, `extensions.<name>`.
   */
  extend<E extends Record<string, AnyExtension>>(
    extensions: NewNames<E, N>,
  ): ExtendStage<C, W, N & E, PT & TypesOfEach<E>>;
}

/**
 * The project's default limits, for what has no `timeout` of its own (an extension's definitions
 * too), each written as a `timeout` is: milliseconds (`0`: none of its own, so inside a scenario it
 * shares the scenario's time, Vitest's `testTimeout` or a tag's `timeout`), or the name of a Vitest
 * tag, whose `timeout` it takes (no such tag, or one without a `timeout`, is an error).
 */
export interface DefaultTimeouts {
  /** Each step's. Default: `0`. A scenario whose tag has a `timeout` has that instead. */
  step?: number | string;
  /**
   * Each `Before`, `After`, `BeforeStep` and `AfterStep` hook's, each World's maker's and each
   * transformer's. Default: Vitest's `hookTimeout`.
   */
  hook?: number | string;
  /** Each `BeforeAll` and `AfterAll` hook's and each context's maker's. Default: Vitest's `hookTimeout`. */
  globalHook?: number | string;
}

/** `defineSupport`'s builder's start, and after an `.extend()`: the project's own `.timeouts()` too. */
export interface SupportStage<N, PT> extends ExtendStage<
  unknown,
  unknown,
  N,
  PT
> {
  extend<E extends Record<string, AnyExtension>>(
    extensions: NewNames<E, N>,
  ): SupportStage<N & E, PT & TypesOfEach<E>>;
  /** The project's default limits, once. */
  timeouts(defaults: DefaultTimeouts): MakersStage<unknown, unknown, N, PT>;
}

/** The builder as `defineSupport` gives it: its start, nothing known. */
export type SupportBuilder = SupportStage<NoExtensions, NoParameterTypes>;

/** The builder as `createExtension` gives it (`defineSupport`'s is one too): its start. */
export type Builder = ExtendStage<
  unknown,
  unknown,
  NoExtensions,
  NoParameterTypes
>;

/** `defineSupport`: its builder given to `define`, the support's functions its result. */
export type DefineSupport = <C = unknown, W = unknown, PT = NoParameterTypes>(
  define?: (sb: SupportBuilder) => Staged<C, W, PT>,
) => Support<C, W, PT>;

/** `createExtension`: its builder given to `define` when a project's support first reaches it. */
export type CreateExtension = <C, W, PT>(
  define: (eb: Builder) => Staged<C, W, PT>,
) => Extension<C, W, PT>;

/**
 * What a project registers, once (`declare module "@lotun/vitest-cucumber"`): `support`, the type
 * of its `defineSupport()`'s result, which types the root's `Given`, `When`, … everywhere.
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface Register {}

/** The registered support's type, else a context and World `unknown`, nothing extended. */
export type Registered = Register extends {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  support: infer S extends Support<any, any, any>;
}
  ? S
  : Support;
