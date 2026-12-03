// The support code as the runtime runs it, built from its calls (a host's support code made them:
// `SupportCall`, `../runner/supportCode.ts`'s `buildSupportCode`). Anywhere.
import type { SupportCodeLibrary } from "@cucumber/core";
import type { Node } from "@cucumber/tag-expressions";
import type { Query } from "./query.ts";
import type { IWorldOptions } from "./world.ts";

/**
 * Compiles a hook's tag expression (cucumber's `parse` by default; a host's own syntax for a
 * convention: `buildSupportCode`'s `compileTags`). Throws for an expression it refuses.
 */
export type TagCompiler = (expression: string) => Node;

// Definitions take and return anything (cucumber's own type for them).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Code = (...args: any[]) => unknown;

/** A World's class, as the runtime makes one per scenario (its options cucumber's `IWorldOptions`). */
export type WorldConstructor = new (options: IWorldOptions) => object;

/**
 * A function that makes the World, as the runtime calls it per scenario (a `world` call's: the
 * plugin's `defineSupport`): given the world parameters alone, its promise awaited. Any value is a
 * World (the user's call, 2026-12-02: no check).
 */
export type WorldFactory = (options: { parameters: unknown }) => unknown;

/** Where a definition was made: `uri` relative to the project's root, with `/`. */
export interface DefinitionLocation {
  uri: string;
  line: number;
  column: number;
}

/**
 * How a definition's code is called. `"@cucumber"`: cucumber's call, what cucumber gives (the World,
 * a BeforeAll or AfterAll hook's context) as `this`, its arguments, its arity check, its callback
 * form. `"@lotun"`: what cucumber gives as `this` and as the first argument (`(world, count) => …`),
 * no arity check, no callback (a promise awaited); a step's `{ dataTable, docString }` always passed
 * after the expression's arguments (each `undefined` when the step has none); a parameter type's
 * transformer given the World first (`(world, ...match) => …`).
 */
export type Convention = "@cucumber" | "@lotun";

/** A support code call, and where it was made. */
export interface SupportCall {
  method: string;
  args: unknown[];
  location?: DefinitionLocation;
  /** The call's stack (a refused call's error gets its frames, so it points at the call). */
  stack?: string;
  /** How its definition's code is called (a step's, a hook's). Default: `"@cucumber"`. */
  convention?: Convention;
}

/** A step's or hook's code (wrapped, if there's a wrapper), with what the runner needs of it. */
export interface Definition {
  code: Code;
  /** Its own timeout (else the default timeout applies). */
  timeout?: number;
  /** How its code is called (its call's `convention`). */
  convention: Convention;
}

/** A `BeforeStep` or `AfterStep` hook (core has none). */
export interface StepHook extends Definition {
  /** Its tag expression, compiled (none: every step). */
  tags?: Node;
}

/** The support code the runtime runs (`../worker/runner/supportCode.ts`'s `buildSupportCode`). */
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
  /** `setWorldConstructor`'s class, if it was called. */
  World?: WorldConstructor;
  /** A `world` call's function, if one was made (never with `World`). */
  makeWorld?: WorldFactory;
}
