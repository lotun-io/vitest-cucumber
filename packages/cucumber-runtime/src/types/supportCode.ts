// The support code as the runtime runs it, built from its calls (a host's support code made them:
// `SupportCall`, `createRuntime`'s `calls`, built by `../runner/support/supportCode.ts`). Anywhere.
import type { SupportCodeLibrary } from "@cucumber/core";
import type { Pickle, SourceReference } from "@cucumber/messages";
import type { Node } from "@cucumber/tag-expressions";
import type { RecordAttachment } from "./attachments.ts";
import type {
  ConventionRules,
  PresetName,
  RunHookTarget,
  Settings,
} from "./convention.ts";
import type { SupportQuery } from "./query.ts";

/**
 * Compiles a hook's tag expression (its call's convention's: `ConventionRules["compileTags"]`).
 * Throws for an expression it refuses.
 */
export type TagCompiler = (expression: string) => Node;

// Definitions take and return anything (cucumber's own type for them).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Code = (...args: any[]) => unknown;

/**
 * What the runtime gives a World's maker after the run's context: the run's world parameters (the
 * runtime's copy, the context's maker's too), and its test case's `attach`: once that test case has
 * ended it throws, whichever runs by then.
 */
export interface WorldRun {
  parameters: unknown;
  attach: RecordAttachment;
  /** The Worlds of what its builder extends, by its names (`ExtensionObjects`). */
  extensions: ExtensionObjects;
  /** The maker's own signal, aborted as its limit or its run's cancel stops it. */
  signal: AbortSignal;
}

/**
 * What a builder's maker gets of what it extends: each extension's object by the name the builder
 * gave it (its `extend` calls), a World maker each one's World (its `makeWorld`'s), a context
 * maker each one's context (its `makeContext`'s); `undefined` for one without that maker.
 * A plain object, made as the maker starts: the extensions' makers have run by then.
 */
export type ExtensionObjects = Readonly<Record<string, unknown>>;

/**
 * A definition's own timeout in milliseconds, `0` for no limit of its own (a scenario's shares
 * the scenario's time); `undefined` where its call gave none (the run's limit applies). Its convention's `timeoutOf` asked each time: what that throws, thrown.
 */
export type OwnTimeout = () => number | undefined;

/** A parameter type as its call made it, what its transformer needs. */
export interface ParameterTypeCall {
  /** Its transformer's. */
  ownTimeout: OwnTimeout;
  /** Whether it has a transformer (none: no code of the user's runs). */
  transforms: boolean;
  /** Where it was defined (`ParameterTypeInfo`). */
  sourceReference: SourceReference;
  /** Its call's convention's rules (how its transformer is called). */
  rules: ConventionRules;
  /** Its call's builder (its transformer's own World), none the support's. */
  builder: object | undefined;
}

/** A builder's World's or context's maker, as its call made it. */
export interface MakerCall<Make> {
  /** The call's: `makeWorld`, `setWorldConstructor`, `makeContext`. */
  method: string;
  make: Make;
  sourceReference: SourceReference;
  ownTimeout: OwnTimeout;
}

/**
 * A function that makes a builder's World, as the runtime calls it per scenario (a `makeWorld`
 * call's: the plugin's `.world()`; a `setWorldConstructor` call's; the settings', the project's
 * where it makes no call): given its builder's context (`ContextFactory`'s, else `undefined`) and `WorldRun`, its promise awaited. Any
 * value is a World: nothing is checked.
 */
export type WorldFactory = (context: unknown, run: WorldRun) => unknown;

/**
 * A function that makes a builder's context, as the runtime calls it once per run (a `makeContext`
 * call's: the plugin's `.context()`; none, the context is `undefined`), given the
 * runtime's copy of the world parameters (what it changes on them, every later World's clone
 * has), its promise awaited. Its value is what the builder's BeforeAll and AfterAll hooks get (a
 * `"@cucumber/cucumber"` one as `this`, a `"@lotun/vitest-cucumber"` one as its argument) and the
 * World's maker.
 */
export type ContextFactory = (options: {
  parameters: unknown;
  extensions: ExtensionObjects;
  signal: AbortSignal;
}) => unknown;

/**
 * Whether a scenario (`pickle`) may start while `inProgress` run (a `setParallelCanAssign` call's
 * function, cucumber's `ParallelAssignmentValidator`): for a host's scheduler, never called by the
 * runtime (`Runtime["parallelCanAssign"]`).
 */
export type ParallelCanAssign = (
  pickle: Pickle,
  inProgress: readonly Pickle[],
) => boolean;

/** Where a definition was made: `uri` relative to the project's root, with `/`. */
export interface DefinitionLocation {
  uri: string;
  line: number;
  column: number;
}

/**
 * A convention's name, one of the caller's (`createRuntime`'s `conventions`): a preset's
 * (`PresetName`) or any other.
 */
export type ConventionName = PresetName | (string & {});

/** A support code call, and where it was made. */
export interface SupportCall {
  method: string;
  args: unknown[];
  location?: DefinitionLocation;
  /** The call's stack (a refused call's error gets its frames, so it points at the call). */
  stack?: string;
  /** The convention its arguments are read by and its definition's code is called by. */
  convention: ConventionName;
  /**
   * The builder the call was made on: an extension (its identity), none the project's own. Its
   * definitions' code gets that builder's own objects, its makers (`makeWorld`, `makeContext`: one
   * of each per builder) what it extends by its names.
   */
  builder?: object;
}

/** A step's or hook's code (wrapped, if there's a wrapper), with what the runner needs of it. */
export interface Definition {
  code: Code;
  ownTimeout: OwnTimeout;
  /** How its code is called (its call's convention's rules). */
  rules: ConventionRules;
  /** A BeforeAll or AfterAll hook's target (`RunHookArguments["on"]`). */
  on?: RunHookTarget;
  /** Its call's builder (`SupportCall["builder"]`). */
  builder?: object;
}

/** A `BeforeStep` or `AfterStep` hook (core has none). */
export interface StepHook extends Definition {
  /** Its tag expression, compiled (none: every step). */
  tags?: Node;
  /** Its tag expression as written, if it has one. */
  tagExpression?: string;
  /** Where it was defined (its line, as a definition's: `../runner/support/supportCode.ts`). */
  sourceReference: SourceReference;
}

/** The support code the runtime runs (`../runner/support/supportCode.ts`'s `buildSupportCode`). */
export interface SupportCode {
  /** Core's library: steps, case hooks, run hooks, parameter types. */
  library: SupportCodeLibrary;
  /** The library's messages, read once: every run's query looks its definitions up there. */
  query: SupportQuery;
  /**
   * The definition behind a function core gives (a step's or a hook's `fn`: always one of the
   * support code's; any other, the runtime's internal error).
   */
  definitionOf(fn: unknown): Definition;
  /** In definition order (cucumber runs `AfterStep` hooks in reverse). */
  beforeStepHooks: StepHook[];
  afterStepHooks: StepHook[];
  /**
   * The settings calls', each the last one's, if one was made: the run's limits
   * (`setDefaultTimeout`), `setParallelCanAssign`'s function. Each replaces what the run starts with
   * (`Settings`, `createRuntime`'s `settings`).
   */
  settings: Partial<Pick<Settings, "timeouts" | "parallelCanAssign">>;
  /**
   * Each builder's World's maker (`makeWorld`, `setWorldConstructor`) and context's (`makeContext`),
   * in the calls' order; `undefined` the project's, which replaces what the run starts with.
   */
  worldMakers: ReadonlyMap<object | undefined, MakerCall<WorldFactory>>;
  contextMakers: ReadonlyMap<object | undefined, MakerCall<ContextFactory>>;
  /** Each parameter type's call, by its name: what its transformer runs as and with. */
  parameterTypes: ReadonlyMap<string, ParameterTypeCall>;
  /**
   * What each builder extends, by the names it gave (`extend` calls, in their order; `undefined`
   * the support's own).
   */
  named: ReadonlyMap<object | undefined, ReadonlyMap<string, object>>;
}
