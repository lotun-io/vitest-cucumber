// What a host may give the runtime (`RuntimeEnvironment`, every setting optional) and what the runtime
// runs with (`ResolvedEnvironment`: each setting the host's, else its default,
// `../environment/resolve.ts`). The runtime is the same in every JavaScript environment: what differs
// between hosts is here. Anywhere.
import type { NewParameterType } from "@cucumber/core";
import type { Convention, TagCompiler } from "./supportCode.ts";

/** The timers and clock the runtime uses (`../environment/timers.ts`). */
export interface Timers {
  setTimeout: (callback: () => void, milliseconds: number) => unknown;
  clearTimeout: (id: unknown) => void;
  /** `Date.now`. */
  now: () => number;
  /** `performance.now`. */
  performanceNow: () => number;
}

/**
 * A host's own parameter type (`../runner/parameterTypes.ts`): core's, without a place in the
 * support code (it has none).
 */
export type HostParameterType = Omit<NewParameterType, "sourceReference">;

/**
 * Where the runtime keeps the running test case's World and BeforeAll or AfterAll hook's context
 * while their code runs (`../environment/scope.ts`: plain variables, or async context).
 */
export interface Scope {
  /** The running test case's World, if any (a World that is `undefined` reads as none). */
  world(): unknown;
  /** The running BeforeAll or AfterAll hook's context: the run's (a context that is `undefined` reads as none). */
  context(): unknown;
  /** Runs `run` with `world` as the World (a step, a case or step hook, a transformer). */
  withWorld<T>(world: unknown, run: () => Promise<T>): Promise<T>;
  /** Runs `run` with `context` as the context (a BeforeAll or AfterAll hook). */
  withContext<T>(context: unknown, run: () => Promise<T>): Promise<T>;
  /** A test case has ended. */
  endTestCase(): void;
}

/**
 * How the runtime hears of an uncaught error while an async definition runs (which then fails it:
 * `../runner/userCode.ts`): listens, calling `fail` with each, and returns how to stop listening, or
 * nothing if there are no uncaught errors to hear.
 */
export type Uncaught = (
  fail: (error: unknown) => void,
) => (() => void) | undefined;

/** What a host may set; each setting has a default. */
export interface RuntimeEnvironment {
  /**
   * Where the World and the context are kept while code runs (`world`, `context`: a host's exports
   * read it). Default: plain variables (`variableScope`); a host with `AsyncLocalStorage` passes
   * `asyncScope(AsyncLocalStorage)`.
   */
  scope?: Scope;
  /**
   * How an uncaught error is heard of while an async definition runs. Default: the environment's own
   * (`../environment/uncaught.ts`: a window's or worker's `error` event and `process`'
   * `uncaughtException`, each where it's there).
   */
  uncaught?: Uncaught;
  /**
   * The timers and clock: timeouts, durations, timestamps. Default: the globals as they are when the
   * runtime is created (a host whose tests fake them passes the real ones, saved before).
   */
  timers?: Timers;
  /**
   * The default timeouts, a definition's own `timeout` aside, in milliseconds: `test` a scenario's
   * steps' and hooks', `hook` BeforeAll's and AfterAll's (`-1`: none). Default: cucumber's, 5000 each.
   */
  defaultTimeouts?: { test: number; hook: number };
  /**
   * Runs a step's code inside it, if the host has it (e.g. a step of a host's own report): `label`
   * the step's text as the feature file reads, keyword included. A case or step hook's code isn't.
   */
  aroundTestStep?: Around;
  /** Runs a BeforeAll or AfterAll hook's code inside it, if the host has it: `label` `BeforeAll`, `AfterAll`. */
  aroundTestRunHook?: Around;
  /** A hook's tags' compiler, by its call's convention. Default: cucumber's `parse`. */
  compileTags?: Partial<Record<Convention, TagCompiler>>;
  /**
   * The host's own parameter types, as built-in as cucumber's (`../runner/parameterTypes.ts`;
   * Storybook's hosts: `{storybook:story}`, an alias of `{string}`). Default: none.
   */
  parameterTypes?: readonly HostParameterType[];
  /**
   * An undefined step's snippets' syntax: `@lotun/vitest-cucumber`'s, or cucumber's (the
   * compatibility kit compares cucumber's). Default: `"@lotun/vitest-cucumber"`'s.
   */
  snippets?: Convention;
}

/**
 * Runs a definition's code (`run`, which gives its outcome, its `failure` the real error if it
 * failed: `../runner/userCode.ts`) inside the host's own (`label` names it), giving its outcome back.
 */
export type Around = <T extends { failure?: { value: unknown } }>(
  label: string,
  run: () => Promise<T>,
) => Promise<T>;

/** The settings that stay unset where the host gives none. */
type Optional = "aroundTestStep" | "aroundTestRunHook";

/** What the runtime runs with: the host's settings, the defaults for the rest. */
export interface ResolvedEnvironment
  extends
    Required<Omit<RuntimeEnvironment, Optional>>,
    Pick<RuntimeEnvironment, Optional> {}
