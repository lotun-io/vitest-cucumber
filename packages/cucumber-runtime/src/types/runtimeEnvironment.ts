// What a host may give the runtime (`RuntimeEnvironment`, every setting optional) and what the runtime
// runs with (`ResolvedEnvironment`: each setting the host's, else its default,
// `../environment/resolve.ts`). The runtime is the same in every JavaScript environment: what differs
// between hosts is here. Anywhere.
import type { Timers } from "../environment/timers.ts";
import type { HostParameterType } from "../runner/parameterTypes.ts";
import type { CucumberApi } from "./cucumber.ts";
import type { Convention, TagCompiler } from "./supportCode.ts";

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
   * (`../environment/uncaught.ts`: a window's or worker's `error` event, else `process`'
   * `uncaughtException`).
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
   * compatibility kit compares cucumber's). Default: `@lotun`'s.
   */
  snippets?: Convention;
  /**
   * Cucumber's API, for support code written for cucumber-js (a project migrating): the
   * `"@cucumber"` calls' (`SupportCall["convention"]`). With it, a scenario's World where the
   * support code makes none is cucumber's `World` (every call's, either convention: a scenario has
   * one), the run's context where it makes none cucumber's `{ parameters }`, a `"@cucumber"` step's
   * table cucumber's `DataTable`. Without it, none of cucumber's objects: the World and the
   * context `undefined` unless the support code makes them, and a `"@cucumber"` call refused.
   */
  "@cucumber"?: CucumberApi;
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
type Optional = "aroundTestStep" | "aroundTestRunHook" | "@cucumber";

/** What the runtime runs with: the host's settings, the defaults for the rest. */
export interface ResolvedEnvironment
  extends
    Required<Omit<RuntimeEnvironment, Optional>>,
    Pick<RuntimeEnvironment, Optional> {}
