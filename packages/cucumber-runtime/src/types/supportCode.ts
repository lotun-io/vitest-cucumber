// The support code as the runtime runs it, built from its calls (a host's support code made them:
// `SupportCall`, `createRuntime`'s `calls`, built by `../runner/supportCode.ts`). Anywhere.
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
 * runtime's copy, the context's maker's too), and its `attach` (`Runtime["attach"]`).
 */
export interface WorldRun {
  parameters: unknown;
  attach: RecordAttachment;
}

/**
 * A function that makes the World, as the runtime calls it per scenario (a `makeWorld` call's: the
 * plugin's `defineSupport` world maker; a `setWorldConstructor` call's; the settings'): given the
 * run's context (`ContextFactory`'s, else `undefined`) and `WorldRun`, its promise awaited. Any
 * value is a World: nothing is checked.
 */
export type WorldFactory = (context: unknown, run: WorldRun) => unknown;

/**
 * A function that makes the run's context, as the runtime calls it once per run (a `makeContext`
 * call's: the plugin's `defineSupport` context maker; none, the context is `undefined`), given the
 * runtime's copy of the world parameters (what it changes on them, every later World's clone
 * has), its promise awaited. Its value is what every BeforeAll and AfterAll hook gets (a
 * `"@cucumber/cucumber"` one as `this`, a `"@lotun/vitest-cucumber"` one as its argument) and the
 * World's factory.
 */
export type ContextFactory = (options: { parameters: unknown }) => unknown;

/**
 * Whether a scenario (`pickle`) may start while `inProgress` run (a `setParallelCanAssign` call's
 * function, cucumber's `ParallelAssignmentValidator`): for a host's scheduler, never called by the
 * runtime (`Runtime["parallelCanAssign"]`).
 */
export type ParallelCanAssign = (
  pickle: Pickle,
  inProgress: readonly Pickle[],
) => boolean;

/**
 * A definition's default timeouts, in milliseconds, as the runner reads one (negative, none):
 * `test` a scenario's steps' and hooks', `hook` BeforeAll's and AfterAll's.
 */
export interface DefaultTimeouts {
  test: number;
  hook: number;
}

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
  /**
   * What the user called, in the host's words, where it isn't the method (the plugin's `makeWorld`
   * call, `defineSupport's world`): an error that's a list of calls names each by it. Default:
   * `method`.
   */
  label?: string;
  /** The convention its arguments are read by and its definition's code is called by. */
  convention: ConventionName;
}

/** A step's or hook's code (wrapped, if there's a wrapper), with what the runner needs of it. */
export interface Definition {
  code: Code;
  /** Its own timeout, in milliseconds, negative for none (else the default timeout applies). */
  timeout?: number;
  /** How its code is called (its call's convention's rules). */
  rules: ConventionRules;
  /** A BeforeAll or AfterAll hook's target (`RunHookArguments["on"]`). */
  on?: RunHookTarget;
}

/** A `BeforeStep` or `AfterStep` hook (core has none). */
export interface StepHook extends Definition {
  /** Its tag expression, compiled (none: every step). */
  tags?: Node;
  /** Its tag expression as written, if it has one. */
  tagExpression?: string;
  /** Where it was defined (its line, as a definition's: `../runner/supportCode.ts`). */
  sourceReference: SourceReference;
}

/** The support code the runtime runs (`../runner/supportCode.ts`'s `buildSupportCode`). */
export interface SupportCode {
  /** Core's library: steps, case hooks, run hooks, parameter types. */
  library: SupportCodeLibrary;
  /** The library's messages, read once: every run's query looks its definitions up there. */
  query: SupportQuery;
  /**
   * The definition behind a function core gives (a step's or a hook's `fn`: always one of the
   * support code's; any other, the plugin's internal error).
   */
  definitionOf(fn: unknown): Definition;
  /** In definition order (cucumber runs `AfterStep` hooks in reverse). */
  beforeStepHooks: StepHook[];
  afterStepHooks: StepHook[];
  /**
   * The settings calls' (`../runner/supportCode.ts`), each the last one's, if one was made: the
   * World's maker (`makeWorld`, `setWorldConstructor`), the run's context's (`makeContext`), the
   * default timeouts (`setDefaultTimeout`), `setParallelCanAssign`'s function. Each replaces what
   * the run starts with (`Settings`, `createRuntime`'s `settings`).
   */
  settings: Partial<
    Pick<
      Settings,
      "makeWorld" | "makeContext" | "defaultTimeouts" | "parallelCanAssign"
    >
  >;
  /**
   * Where what may run as no definition was defined (`currentDefinition`'s `sourceReference`):
   * `settings`' makers, the last call's, if one was made; each parameter type, by its name.
   */
  places: {
    makeWorld?: SourceReference;
    makeContext?: SourceReference;
    parameterTypes: ReadonlyMap<string, SourceReference>;
  };
}
