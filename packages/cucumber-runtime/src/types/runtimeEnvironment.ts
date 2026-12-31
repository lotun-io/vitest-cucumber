// What a host may give the runtime (`RuntimeEnvironment`, every setting optional) and what the runtime
// runs with (`ResolvedEnvironment`: each setting the host's, else its default,
// `../environment/resolve.ts`). The runtime is the same in every JavaScript environment: what differs
// between hosts is here. Anywhere.

/** The timers and clock the runtime uses (`../environment/timers.ts`). */
export interface Timers {
  setTimeout: (callback: () => void, milliseconds: number) => unknown;
  clearTimeout: (id: unknown) => void;
  /** `Date.now`. */
  now: () => number;
  /** `performance.now`. */
  performanceNow: () => number;
}

/** A host's own parameter type (`../runner/support/parameterTypes.ts`), used by a step like a built-in one. */
export interface HostParameterType {
  /** Its name in a step's text: `color` for `{color}`. */
  name: string;
  /** What it matches: one pattern or several. */
  regexp: RegExp | string | readonly RegExp[] | readonly string[];
  /** Makes its value of what was matched (each group's text). Without one, the text. */
  transformer?: ((...match: string[]) => unknown) | undefined;
  /** Whether an undefined step's snippet may use it. Default: `true`. */
  useForSnippets?: boolean | undefined;
  /** Whether it's taken before other types where a step's regular expression matches both. Default: `false`. */
  preferForRegexpMatch?: boolean | undefined;
}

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
 * `../runner/code/userCode.ts`): listens, calling `fail` with each, and returns how to stop listening, or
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
   * The host's own parameter types, as built-in as cucumber's (`../runner/support/parameterTypes.ts`: an
   * alias of `{string}` under another name, say). Default: none.
   */
  parameterTypes?: readonly HostParameterType[];
}

/** What the runtime runs with: the host's settings, the defaults for the rest. */
export type ResolvedEnvironment = Required<RuntimeEnvironment>;
