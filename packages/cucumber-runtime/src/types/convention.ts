// A convention's rules: everything the runtime does differently for a support code call by its
// `convention` (`SupportCall["convention"]`, a name: the caller's `createRuntime` `conventions`
// have each name's rules, `../runner/support/conventions.ts`). How its arguments are read and checked, how
// its code is called, what its `tags` are written in. The runner asks a definition's rules and
// names no convention itself. A run's settings aren't a convention's (`Settings`: the World, the
// context, its limits, an undefined step's snippet, a coordinator): the caller gives them
// (`createRuntime`'s `settings`). The runtime's two presets (`Preset`, `../presets/presets.ts`)
// each a convention and the settings a run in its style starts with. Anywhere.
import type { GeneratedExpression } from "@cucumber/cucumber-expressions";
import type {
  GherkinDocument,
  Pickle,
  PickleDocString,
  PickleStep,
  PickleTable,
  TestStepResultStatus,
} from "@cucumber/messages";
import type { Timeouts } from "./run.ts";
import type {
  Code,
  ContextFactory,
  ParallelCanAssign,
  TagCompiler,
  WorldFactory,
} from "./supportCode.ts";

/**
 * A definition's own timeout as its call wrote it: a number, or a name its convention knows
 * (`ConventionRules["timeoutOf"]` makes a limit of either); without one, the run's limit applies
 * (`Timeouts`).
 */
export type WrittenTimeout = number | string | undefined;

export interface StepArguments {
  pattern: string | RegExp;
  code: Code;
  timeout: WrittenTimeout;
  /** What `setDefinitionFunctionWrapper`'s wrapper gets with the code, where the wrapper applies. */
  wrapperOptions: unknown;
}

export interface ScenarioHookArguments {
  code: Code;
  timeout: WrittenTimeout;
  name: string | undefined;
  /** Its tag expression, as written. */
  tags: string | undefined;
}

export interface StepHookArguments {
  code: Code;
  timeout: WrittenTimeout;
  /** Its tag expression, as written. */
  tags: string | undefined;
}

export interface RunHookArguments {
  code: Code;
  timeout: WrittenTimeout;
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
  /** Its transformer's. */
  timeout: WrittenTimeout;
}

/**
 * What a definition gets of its scenario: the user's code's own copies, one for the whole attempt, and
 * what ends the scenario there.
 */
export interface InvocationScenario {
  pickle: Pickle;
  /** One copy for every scenario of its file. */
  gherkinDocument: GherkinDocument;
  /**
   * Ends the step or hook there, its result `SKIPPED` (its `message` the reason), whatever its code does
   * then: the steps after it are skipped. It throws an Error `scenario skipped`, its cause the reason, for
   * this one call of its code: after that ended, a `RuntimeError` of kind `"user"`.
   */
  skip: (reason?: string) => never;
  /** The same, its result `PENDING`. */
  pending: (reason?: string) => never;
}

/** What a step, or a BeforeStep or AfterStep hook, gets of the step. */
export interface InvocationStep {
  /** One of `InvocationScenario["pickle"]`'s steps. */
  pickle: PickleStep;
  /**
   * Its data table and doc string, as Gherkin has them: the runtime's own, no copy, for the convention to
   * make new objects from. The user's code never gets them as they are: what it writes would stay.
   */
  arguments: readonly (PickleTable | PickleDocString)[];
}

/** How its scenario, or its step, ended: an After or AfterStep hook's. */
export interface InvocationResult {
  /** The scenario's worst status so far, or the step's. */
  status: TestStepResultStatus;
  /**
   * What failed or stopped it, in order: the scenario's so far, or the step's. An Error as it was
   * thrown, any other value an Error `Thrown value: …` with its text, the value its cause; what stopped it
   * an Error `scenario skipped`, `scenario pending` or `scenario cancelled`, its cause the reason, before
   * what its code threw then. Whether it failed is `status`'s.
   */
  errors: Error[];
}

/**
 * What a definition gets: a step's expression's arguments (`parameters`; a hook has none); what
 * cucumber's call passes after them, kept apart for the convention's `call` to place (`data`: a
 * step's data, its convention's `stepData`, or a hook's parameter, `{ pickle, … }`); how many
 * arguments its code may take if it's synchronous or returns a promise (`lengths`, `data`
 * counted; one more than the last: with cucumber's callback), as cucumber's
 * `getInvocationParameters` has them; and the scenario and step it runs for, and how they ended, for a
 * convention that gives them otherwise than cucumber.
 */
export interface Invocation {
  parameters: unknown[];
  data: unknown[];
  lengths: number[];
  scenario: InvocationScenario;
  /** None for a Before or After hook. */
  step?: InvocationStep;
  /** An After or AfterStep hook's alone; none if the AfterStep hook's step didn't run. */
  result?: InvocationResult;
}

/** A call of a definition's code: its arguments and its `this`. */
export interface CodeCall {
  args: unknown[];
  thisArg: unknown;
}

export interface ConventionRules {
  /**
   * A call's arguments (`method`'s: `Given`, `Before`, …), parsed and checked. A wrong call throws
   * a `RuntimeError` of kind `"user"` (`../utils/errors.ts`: the builder gives it the call's frames); anything
   * else a reader throws is a bug of the reader's (`../runner/support/callErrors.ts`).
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
     * `defineParameterType`: its options an object, the rest unchecked (a name or a regular
     * expression core can't build is refused at its call; a transformer that's no function fails
     * each step that uses it).
     */
    parameterType(method: string, args: unknown[]): ParameterTypeArguments;
    /**
     * `makeWorld`, `setWorldConstructor`: a builder's World's maker. A settings reader returns what its
     * call sets, `{}` nothing (a call ignored: the run's setting stays what it was).
     */
    makeWorld(
      method: string,
      args: unknown[],
    ): { makeWorld?: WorldFactory; timeout?: WrittenTimeout };
    /** `makeContext`: a builder's context's maker. */
    makeContext(
      method: string,
      args: unknown[],
    ): { makeContext?: ContextFactory; timeout?: WrittenTimeout };
    /** `setDefaultTimeout`: the run's limits, as the runner reads one (`0`, none). */
    timeouts(method: string, args: unknown[]): { timeouts?: Timeouts };
    /** `setParallelCanAssign`: the function, kept for a host's scheduler. */
    parallelCanAssign(
      method: string,
      args: unknown[],
    ): { parallelCanAssign?: ParallelCanAssign };
  };
  /**
   * A definition's own timeout as its call wrote it (`WrittenTimeout`), in milliseconds: `0`
   * none of its own (`Timeouts`), `undefined` the run's limit, as if its call gave none. Asked each time the definition runs, so a name may be another limit in
   * another run; `method`, the call's (`"After"`). What it throws fails what was to run: a `RuntimeError` of kind `"user"` (the runtime gives it the
   * call's frames), anything else a bug of the rule's.
   */
  timeoutOf(timeout: number | string, method: string): number | undefined;
  /** Whether `setDefinitionFunctionWrapper`'s wrapper wraps its definitions' code. */
  wrapped: boolean;
  /** Compiles a hook's `tags`. */
  compileTags: TagCompiler;
  /**
   * How a step's or a scenario's or step's hook's `code` is called for `invocation`, with its
   * builder's World (the support's: the scenario's World) and its own signal (aborted as its limit
   * or its run's cancel stops it); `invalid`: why it can't be (the step's or hook's failure).
   */
  call(
    code: Code,
    invocation: Invocation,
    world: unknown,
    signal: AbortSignal,
  ): CodeCall & { invalid?: string };
  /**
   * How a BeforeAll or AfterAll hook's code is called, with its builder's context (the support's:
   * the run's context) and its own signal.
   */
  runHookCall(context: unknown, signal: AbortSignal): CodeCall;
  /**
   * What its parameter types' transformers get as `this`, given the transformer's builder's World
   * and its own signal (none: the scenario's World, as cucumber's core gives it).
   */
  transformerThis?(world: unknown, signal: AbortSignal): unknown;
  /**
   * What a step's code gets of the step's data table and doc string, where its `call` puts it
   * (`Invocation`'s `data`; none: a convention whose `call` takes them from its `step`, as the
   * plugin's. Cucumber's: a table as the runtime's `DataTable`; a host
   * overriding this gives its own, as the plugin gives cucumber's steps the installed cucumber's).
   */
  stepData(
    stepArguments: readonly (PickleTable | PickleDocString)[],
  ): unknown[];
  /** Whether its code may take cucumber's callback (one more argument than it's given). */
  callback: boolean;
  /**
   * Whether a step's or hook's code that returns `"skipped"` or `"pending"` is that (cucumber's); if
   * not, what it returns says nothing (`InvocationScenario`'s `skip` and `pending` do).
   */
  returnsStatus: boolean;
}

/** An undefined step's snippet: a call of `functionName` for `expression`. */
export type MakeSnippet = (
  functionName: string,
  expression: GeneratedExpression,
  pickleStep: PickleStep,
) => string;

/**
 * Whether a failed hook skips the rest of its group, by the group's kind: a run's BeforeAll hooks,
 * its AfterAll hooks; a scenario's Before hooks, its After hooks; a step's BeforeStep hooks, its
 * AfterStep hooks. Failed: it threw or timed out; for `before` and `beforeStep`, anything but passed
 * (it's skipped or pending). The next group never depends on it: a failed Before still
 * skips the steps, and the After hooks run.
 */
export interface SkipRemainingHooks {
  beforeAll: boolean;
  before: boolean;
  beforeStep: boolean;
  afterStep: boolean;
  after: boolean;
  afterAll: boolean;
}

/**
 * What a run starts with (`createRuntime`'s `settings`): the World's and the context's makers (a
 * missing one, the World or the context `undefined`: no code run to make it), its limits, which
 * hooks a failed one skips, `setParallelCanAssign`'s function, an undefined step's snippet, whether
 * the run has a coordinator. A call of the project's own replaces the World's and the context's
 * makers (`SupportCode["worldMakers"]`, `["contextMakers"]`), the limits and `parallelCanAssign`
 * (`SupportCode["settings"]`), whatever its convention; the others none.
 */
export interface Settings {
  makeWorld?: WorldFactory;
  makeContext?: ContextFactory;
  /** A run's limits, unless the host gives it its own (`RunControl["timeouts"]`). */
  timeouts: Timeouts;
  skipRemainingHooks: SkipRemainingHooks;
  parallelCanAssign: ParallelCanAssign;
  makeSnippet: MakeSnippet;
  /**
   * Whether a run has a coordinator: `true`, a BeforeAll or AfterAll hook `on: "COORDINATOR"` is
   * taken (`Runtime["beforeAll"]`'s `filter` picks which hooks a run runs); `false`, it's refused
   * at its call, whatever its convention.
   */
  coordinator: boolean;
}

/**
 * The runtime's presets' names (`createPreset`), each its convention's. How a definition's code is
 * called. `"@cucumber/cucumber"`: cucumber's call, what cucumber gives (the World, a BeforeAll or
 * AfterAll hook's context: the run's) as `this`, its arguments, its arity check, its callback form.
 * `"@lotun/vitest-cucumber"`: no `this`; the first argument one object, its builder's World: a
 * step's `({ world, scenario, step, signal }, count) => …` (`step`'s `dataTable` and `docString` each
 * `undefined` when the step has none; its doc string a `DocString`, `./docString.ts`, where
 * cucumber's is the text), a hook's the same without `step`, but for a BeforeStep or AfterStep hook's,
 * and with `result` (`{ status, errors }`) for an After or AfterStep hook's,
 * a BeforeAll or AfterAll hook's `{ context, signal }` (its builder's context), a parameter type's
 * transformer `({ world, signal }, ...match) => …`; no arity check, no callback (a promise awaited). What a builder extends its makers alone get. Each one's rules, all
 * of them: `../presets/`.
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
