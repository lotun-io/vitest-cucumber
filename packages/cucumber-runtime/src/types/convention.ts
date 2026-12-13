// A convention's rules: everything the runtime does differently for a support code call by its
// `convention` (`SupportCall["convention"]`, a name: `../conventions/conventions.ts` has each
// name's rules). How its arguments are read and checked, how its code is called, what its `tags`
// are written in, and what a run starts with where it's the one `settingsFrom` names (`Settings`:
// the World, the context, the default timeouts, an undefined step's snippet). The runner asks a
// definition's rules and names no convention itself. A host changes a convention's rules, or adds a convention of its
// own, by its name (`createRuntime`'s `conventions`: `Conventions`). Anywhere.
import type { GeneratedExpression } from "@cucumber/cucumber-expressions";
import type {
  PickleDocString,
  PickleStep,
  PickleTable,
} from "@cucumber/messages";
import type {
  Code,
  ContextFactory,
  Convention,
  DefaultTimeouts,
  ParallelCanAssign,
  TableClass,
  TagCompiler,
  WorldFactory,
} from "./supportCode.ts";

/**
 * A definition's own timeout as the runner reads one: in milliseconds, negative for none; without
 * one (`undefined`, `null`), the host's default applies.
 */
type OwnTimeout = number | undefined;

export interface StepArguments {
  pattern: string | RegExp;
  code: Code;
  timeout: OwnTimeout;
  /** What `setDefinitionFunctionWrapper`'s wrapper gets with the code, where the wrapper applies. */
  wrapperOptions: unknown;
}

export interface ScenarioHookArguments {
  code: Code;
  timeout: OwnTimeout;
  name: string | undefined;
  /** Its tag expression, as written. */
  tags: string | undefined;
}

export interface StepHookArguments {
  code: Code;
  timeout: OwnTimeout;
  /** Its tag expression, as written. */
  tags: string | undefined;
}

export interface RunHookArguments {
  code: Code;
  timeout: OwnTimeout;
  name: string | undefined;
  /** Where it runs: each worker's run (cucumber's default) or once, on the coordinator. */
  on: RunHookTarget;
}

/** Where a BeforeAll or AfterAll hook runs (cucumber's `HookTarget`). */
export type RunHookTarget = "WORKER" | "COORDINATOR";

/** A parameter type as core's builder takes one: its transformer called as cucumber calls it. */
export interface ParameterTypeArguments {
  name: string;
  regexp: RegExp | string | RegExp[] | string[];
  /** `this` the World, then the match's groups. */
  transformer: ((...match: string[]) => unknown) | undefined;
  useForSnippets: boolean;
  preferForRegexpMatch: boolean;
}

/**
 * What a definition gets, and how many of them its code may take if it's synchronous or returns a
 * promise (`lengths`; one more than the last: with cucumber's callback), as cucumber's
 * `getInvocationParameters` has them.
 */
export interface Invocation {
  parameters: unknown[];
  lengths: number[];
}

/** A call of a definition's code: its arguments and its `this`. */
export interface CodeCall {
  args: unknown[];
  thisArg: unknown;
}

export interface ConventionRules {
  /**
   * A call's arguments (`method`'s: `Given`, `Before`, …), parsed and checked. A wrong call throws
   * `runtimeUserError` (`../utils/errors.ts`: the builder gives it the call's frames); anything
   * else a reader throws is a bug of the reader's (`../runner/supportCode.ts`).
   */
  parseArguments: {
    step(method: string, args: unknown[]): StepArguments;
    /** `Before`, `After`. */
    scenarioHook(method: string, args: unknown[]): ScenarioHookArguments;
    /** `BeforeStep`, `AfterStep`. */
    stepHook(method: string, args: unknown[]): StepHookArguments;
    /** `BeforeAll`, `AfterAll`. */
    runHook(method: string, args: unknown[]): RunHookArguments;
    /**
     * `defineParameterType`: its options an object, the rest unchecked (core refuses one it can't
     * build, at its call).
     */
    parameterType(method: string, args: unknown[]): ParameterTypeArguments;
    /** `makeWorld`, `setWorldConstructor`: the World's maker. */
    makeWorld(method: string, args: unknown[]): { makeWorld: WorldFactory };
    /** `makeContext`: the run's context's maker. */
    makeContext(
      method: string,
      args: unknown[],
    ): { makeContext: ContextFactory };
    /** `setDefaultTimeout`: the default timeouts, as the runner reads one (negative, none). */
    defaultTimeouts(
      method: string,
      args: unknown[],
    ): { defaultTimeouts: DefaultTimeouts };
    /** `setParallelCanAssign`: the function, kept for a host's scheduler. */
    parallelCanAssign(
      method: string,
      args: unknown[],
    ): { parallelCanAssign: ParallelCanAssign };
  };
  /** Whether `setDefinitionFunctionWrapper`'s wrapper wraps its definitions' code. */
  wrapped: boolean;
  /** Compiles a hook's `tags`. */
  compileTags: TagCompiler;
  /**
   * How a step's or a scenario's or step's hook's `code` is called for `invocation`, with the
   * scenario's World; `invalid`: why it can't be (the step's or hook's failure).
   */
  call(
    code: Code,
    invocation: Invocation,
    world: unknown,
  ): CodeCall & { invalid?: string };
  /** How a BeforeAll or AfterAll hook's code is called, with the run's context. */
  runHookCall(context: unknown): CodeCall;
  /**
   * What a step's code gets after its expression's arguments, of the step's data table and doc
   * string (a table as a `Table`).
   */
  stepData(
    stepArguments: readonly (PickleTable | PickleDocString)[],
    Table: TableClass,
  ): unknown[];
  /** Whether its code may take cucumber's callback (one more argument than it's given). */
  callback: boolean;
  /** What a run starts with, where `RuntimeEnvironment["settingsFrom"]` names this convention. */
  settings: Settings;
}

/** An undefined step's snippet: a call of `functionName` for `expression`. */
export type MakeSnippet = (
  functionName: string,
  expression: GeneratedExpression,
  pickleStep: PickleStep,
) => string;

/**
 * What a run starts with: the settings of the convention `RuntimeEnvironment["settingsFrom"]`
 * names. A settings call replaces one (`SupportCode["settings"]`: the last call's, whatever its
 * convention); `makeSnippet` none. A missing one: the World and the context `undefined`, no default
 * timeout, every scenario assignable; a missing `makeSnippet` is the runtime's error as it's made.
 */
export interface Settings {
  makeWorld?: WorldFactory;
  makeContext?: ContextFactory;
  /** As the runner reads a timeout: in milliseconds, negative for none. */
  defaultTimeouts?: DefaultTimeouts;
  parallelCanAssign?: ParallelCanAssign;
  makeSnippet?: MakeSnippet;
  /**
   * Whether a run has a coordinator: `false`, a BeforeAll or AfterAll hook `on: "COORDINATOR"` is
   * refused at its call, whatever its convention. Missing: taken (`Runtime["beforeAll"]`'s
   * predicate picks which hooks a run runs).
   */
  coordinator?: boolean;
}

/**
 * A host's change of a convention's rules: the members it gives, the rest the convention's own
 * (`parseArguments` and `settings` key by key).
 */
export type ConventionOverrides = Partial<
  Omit<ConventionRules, "parseArguments" | "settings">
> & {
  parseArguments?: Partial<ConventionRules["parseArguments"]>;
  settings?: Settings;
};

/**
 * A host's conventions, by name (`createRuntime`'s `conventions`): one of the runtime's own names,
 * its overrides; any other name, a convention of the host's own, every member given (a missing
 * one is the runtime's error).
 */
export type Conventions = Partial<Record<Convention, ConventionOverrides>> &
  Record<string, ConventionOverrides>;
