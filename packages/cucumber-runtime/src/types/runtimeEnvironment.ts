// What a host may give the runtime (`RuntimeEnvironment`, every setting optional) and what the runtime
// runs with (`ResolvedEnvironment`: each setting the host's, else its default,
// `../environment/resolve.ts`). The runtime is the same in every JavaScript environment: what differs
// between hosts is here. Anywhere.
import type { NewParameterType } from "@cucumber/core";
import type { ConventionName } from "./supportCode.ts";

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
   * The host's own parameter types, as built-in as cucumber's (`../runner/parameterTypes.ts`;
   * Storybook's hosts: `{storybook:story}`, an alias of `{string}`). Default: none.
   */
  parameterTypes?: readonly HostParameterType[];
  /**
   * The convention whose settings a run starts with (`ConventionRules["settings"]`: the World,
   * the context, the default timeouts, an undefined step's snippet, a coordinator; each but the
   * snippet and the coordinator changed by a settings call, the last one's):
   * `@lotun/vitest-cucumber`'s (no World, no context, no default timeout, no coordinator),
   * cucumber's (its `World`, `{ parameters }`, 5000 ms, a coordinator), or one of the host's. A
   * name that's no convention is the runtime's error as it's made. Default: the default convention,
   * `"@lotun/vitest-cucumber"`.
   */
  settingsFrom?: ConventionName;
}

/** What the runtime runs with: the host's settings, the defaults for the rest. */
export type ResolvedEnvironment = Required<RuntimeEnvironment>;
