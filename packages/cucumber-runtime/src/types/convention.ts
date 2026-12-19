// A convention's rules: everything the runtime does differently for a support code call by its
// `convention` (`SupportCall["convention"]`, a name: the caller's `createRuntime` `conventions`
// have each name's rules, `../runner/conventions.ts`). How its arguments are read and checked, how
// its code is called, what its `tags` are written in. The runner asks a definition's rules and
// names no convention itself. A run's settings aren't a convention's (`Settings`: the World, the
// context, the default timeouts, an undefined step's snippet, a coordinator): the caller gives them
// (`createRuntime`'s `settings`). The runtime's two presets (`Preset`, `../presets/presets.ts`)
// each a convention and the settings a run in its style starts with. Anywhere.
import type { GeneratedExpression } from "@cucumber/cucumber-expressions";
import type {
  PickleDocString,
  PickleStep,
  PickleTable,
} from "@cucumber/messages";
import type {
  Code,
  ContextFactory,
  DefaultTimeouts,
  ParallelCanAssign,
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
    /**
     * `makeWorld`, `setWorldConstructor`: the World's maker. A settings reader returns what its
     * call sets, `{}` nothing (a call ignored: the run's setting stays what it was).
     */
    makeWorld(method: string, args: unknown[]): { makeWorld?: WorldFactory };
    /** `makeContext`: the run's context's maker. */
    makeContext(
      method: string,
      args: unknown[],
    ): { makeContext?: ContextFactory };
    /** `setDefaultTimeout`: the default timeouts, as the runner reads one (negative, none). */
    defaultTimeouts(
      method: string,
      args: unknown[],
    ): { defaultTimeouts?: DefaultTimeouts };
    /** `setParallelCanAssign`: the function, kept for a host's scheduler. */
    parallelCanAssign(
      method: string,
      args: unknown[],
    ): { parallelCanAssign?: ParallelCanAssign };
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
   * string (the runtime's conventions: a table as the runtime's `DataTable`; a host overriding
   * this gives its own, as the plugin gives cucumber's steps the installed cucumber's).
   */
  stepData(
    stepArguments: readonly (PickleTable | PickleDocString)[],
  ): unknown[];
  /** Whether its code may take cucumber's callback (one more argument than it's given). */
  callback: boolean;
}

/** An undefined step's snippet: a call of `functionName` for `expression`. */
export type MakeSnippet = (
  functionName: string,
  expression: GeneratedExpression,
  pickleStep: PickleStep,
) => string;

/**
 * What a run starts with (`createRuntime`'s `settings`): the World's and the context's makers (a
 * missing one, the World or the context `undefined`: no code run to make it), the default
 * timeouts, `setParallelCanAssign`'s function, an undefined step's snippet, whether the run has a
 * coordinator. A settings call of the support code replaces the World's and the context's makers,
 * the default timeouts and `parallelCanAssign` (`SupportCode["settings"]`: the last call's,
 * whatever its convention); `makeSnippet` and `coordinator` none.
 */
export interface Settings {
  makeWorld?: WorldFactory;
  makeContext?: ContextFactory;
  /** As the runner reads a timeout: in milliseconds, negative for none. */
  defaultTimeouts: DefaultTimeouts;
  parallelCanAssign: ParallelCanAssign;
  makeSnippet: MakeSnippet;
  /**
   * Whether a run has a coordinator: `true`, a BeforeAll or AfterAll hook `on: "COORDINATOR"` is
   * taken (`Runtime["beforeAll"]`'s predicate picks which hooks a run runs); `false`, it's refused
   * at its call, whatever its convention.
   */
  coordinator: boolean;
}

/**
 * The runtime's presets' names (`createPreset`), each its convention's. How a definition's code is
 * called. `"@cucumber/cucumber"`: cucumber's call, what cucumber gives (the World, a BeforeAll or
 * AfterAll hook's context: the run's) as `this`, its arguments, its arity check, its callback form.
 * `"@lotun/vitest-cucumber"`: no `this`; the first argument is the World (`(world, count) => …`)
 * or, a BeforeAll or AfterAll hook's, the run's context; no arity check, no callback (a promise
 * awaited); a step's `{ dataTable, docString }` always passed after the expression's arguments
 * (each `undefined` when the step has none; its doc string a `DocString`, `./docString.ts`, where
 * cucumber's is the text); a parameter type's transformer given the World first
 * (`(world, ...match) => …`). Each one's rules, all of them: `../presets/`.
 */
export type PresetName = "@cucumber/cucumber" | "@lotun/vitest-cucumber";

/**
 * One of the runtime's presets (`createPreset`): a convention's rules and the settings a run in its
 * style starts with, each object made for the caller alone (whatever it changes reaches no other).
 */
export interface Preset {
  convention: ConventionRules;
  settings: Settings;
}

/**
 * The conventions a runtime's calls are read and called by, by name (`createRuntime`'s
 * `conventions`): every name a call gives (`SupportCall["convention"]`), each the caller's.
 */
export type Conventions = Record<string, ConventionRules>;
