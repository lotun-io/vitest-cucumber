// The support code as the runtime runs it, built from its calls (a host's support code made them:
// `SupportCall`, `createRuntime`'s `calls`, built by `../runner/supportCode.ts`). Anywhere.
import type { SupportCodeLibrary } from "@cucumber/core";
import type { PickleTable } from "@cucumber/messages";
import type { Node } from "@cucumber/tag-expressions";
import type { Query } from "./query.ts";

/**
 * Compiles a hook's tag expression (cucumber's `parse` by default; a host's own syntax for a
 * convention: `RuntimeEnvironment["compileTags"]`). Throws for an expression it refuses.
 */
export type TagCompiler = (expression: string) => Node;

// Definitions take and return anything (cucumber's own type for them).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Code = (...args: any[]) => unknown;

/**
 * A function that makes the World, as the runtime calls it per scenario (a `world` call's: the
 * plugin's `defineSupport`): given the run's context (`ContextFactory`'s, else `undefined`), its
 * promise awaited. Any value is a World: nothing is checked.
 */
export type WorldFactory = (context: unknown) => unknown;

/**
 * A function that makes the run's context, as the runtime calls it once per run (a `context`
 * call's: the plugin's `defineSupport`; none, the context is `undefined`), given the runtime's copy
 * of the world parameters (what it changes on them, every later World's clone has), its promise
 * awaited. Its value is what every BeforeAll and AfterAll hook gets (as
 * `this`, a `"@lotun/vitest-cucumber"` one as its argument too) and the World's factory.
 */
export type ContextFactory = (options: { parameters: unknown }) => unknown;

/** Where a definition was made: `uri` relative to the project's root, with `/`. */
export interface DefinitionLocation {
  uri: string;
  line: number;
  column: number;
}

/**
 * How a definition's code is called. `"@cucumber/cucumber"`: cucumber's call, what cucumber gives (the World,
 * a BeforeAll or AfterAll hook's context: the run's) as `this`, its arguments, its arity check, its
 * callback form. `"@lotun/vitest-cucumber"`: what cucumber gives as `this`, and as the first argument
 * the World (`(world, count) => …`) or, a BeforeAll or AfterAll hook's, the run's context,
 * no arity check, no callback (a promise awaited); a step's `{ dataTable, docString }` always passed
 * after the expression's arguments (each `undefined` when the step has none); a parameter type's
 * transformer given the World first (`(world, ...match) => …`).
 */
export type Convention = "@cucumber/cucumber" | "@lotun/vitest-cucumber";

/** A support code call, and where it was made. */
export interface SupportCall {
  method: string;
  args: unknown[];
  location?: DefinitionLocation;
  /** The call's stack (a refused call's error gets its frames, so it points at the call). */
  stack?: string;
  /**
   * What the user called, in the host's words, where it isn't the method (the plugin's `world`
   * call, `defineSupport`'s world): an error that's a list of calls names each by it. Default: `method`.
   */
  label?: string;
  /** How its definition's code is called (a step's, a hook's). Default: `"@lotun/vitest-cucumber"`. */
  convention?: Convention;
  /**
   * A step's data table class (a `"@cucumber/cucumber"` step's: the `DataTable` of the cucumber its call was
   * made on, so its code's `instanceof` holds). Default: the runtime's `DataTable`.
   */
  DataTable?: TableClass;
}

/** A data table's class, made from the step's Gherkin table. */
export type TableClass = new (table: PickleTable) => unknown;

/** A step's or hook's code (wrapped, if there's a wrapper), with what the runner needs of it. */
export interface Definition {
  code: Code;
  /** Its own timeout, in milliseconds, negative for none (else the default timeout applies). */
  timeout?: number;
  /** How its code is called (its call's `convention`). */
  convention: Convention;
  /** A step's data table class (its call's `DataTable`), if not the runtime's. */
  DataTable?: TableClass;
}

/** A `BeforeStep` or `AfterStep` hook (core has none). */
export interface StepHook extends Definition {
  /** Its tag expression, compiled (none: every step). */
  tags?: Node;
}

/** The support code the runtime runs (`../runner/supportCode.ts`'s `buildSupportCode`). */
export interface SupportCode {
  /** Core's library: steps, case hooks, run hooks, parameter types. */
  library: SupportCodeLibrary;
  /** The library's messages, read once: every run's query builds on it (its `support`). */
  query: Query;
  /**
   * The definition behind a function core gives (a step's or a hook's `fn`: always one of the
   * support code's; any other, the plugin's internal error).
   */
  definitionOf(fn: unknown): Definition;
  /** In definition order (cucumber runs `AfterStep` hooks in reverse). */
  beforeStepHooks: StepHook[];
  afterStepHooks: StepHook[];
  /** A `world` call's function, if one was made. */
  makeWorld?: WorldFactory;
  /** A `context` call's function, if one was made. */
  makeContext?: ContextFactory;
}
