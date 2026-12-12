// The support code, built from its calls (`Given`, `Before`, …, as a host's support code made
// them: each one's method, its arguments and where it was made), read as cucumber 13.3.0's builder
// reads them (`lib/support_code_library_builder/index.ts`), with its validation
// (`./validateArguments.ts`).
//
// Steps, `Before`/`After`, `BeforeAll`/`AfterAll` and parameter types go to the plugin's port of
// the builder of cucumber's composition library, `@cucumber/core` (`./supportCodeBuilder.ts`: a
// definition cucumber refuses as it builds is that definition's error, made the runtime's at its
// call here). A refused call is the user's error at the call (`userError`: its frames the call's
// recorded stack; cucumber's own error, a definition it refuses, the cause, without its frames).
//
// What core doesn't have stays here, for the runtime (`./runner.ts`, `./testCaseRunner.ts`):
// - `BeforeStep` and `AfterStep`;
// - each definition's timeout (a `"@lotun/vitest-cucumber"` one's `0` is none, as Vitest's; a
//   `"@cucumber/cucumber"` one's is cucumber's: `-1` none, `0` at once) and wrapper options;
// - the definition function wrapper (`setDefinitionFunctionWrapper`'s, the last call's: applied to
//   every `"@cucumber/cucumber"` definition, before or after it, as cucumber applies it as it
//   finalizes; never to a `"@lotun/vitest-cucumber"` one);
// - how its code is called (its call's `convention`: a `"@lotun/vitest-cucumber"` parameter type's
//   transformer given the World first, without `this`, here);
// - a `"@cucumber/cucumber"` step's data table class (its call's `DataTable`);
// - the World, a `world` call's function, and the run's context, a `context` call's function (both
//   the plugin's `defineSupport`'s; none, `undefined`).
//
// The World is never a class: `setWorldConstructor` isn't supported, nor is `setDefaultTimeout`
// (the default timeout is the host's) or `setParallelCanAssign`, each refused here. Each call's
// location is the host's (`SupportCall["location"]`).
import { IdGenerator, type SourceReference } from "@cucumber/messages";
import { parse } from "@cucumber/tag-expressions";
import type { HostParameterType } from "../types/runtimeEnvironment.ts";
import type {
  Code,
  ContextFactory,
  Convention,
  Definition,
  StepHook,
  SupportCall,
  SupportCode,
  TagCompiler,
  WorldFactory,
} from "../types/supportCode.ts";
import {
  RuntimeError,
  runtimeErrorKind,
  stackAtCall,
  userError,
} from "../utils/errors.ts";
import { createQuery } from "./query.ts";
import {
  createSupportCodeBuilder,
  DefinitionError,
} from "./supportCodeBuilder.ts";
import { invalidArgument } from "./validateArguments.ts";

type Options = Record<string, unknown>;

const stepMethods = new Set(["Given", "When", "Then", "defineStep"]);

/**
 * A definition's own timeout, of its call's `timeout` option: a `"@lotun/vitest-cucumber"` call's
 * `0` is none (Vitest's `testTimeout: 0`), written as cucumber's none; anything else as given.
 */
const timeoutOf = (timeout: unknown, convention: Convention) =>
  convention === "@lotun/vitest-cucumber" && timeout === 0
    ? -1
    : (timeout as number | undefined);

/**
 * Cucumber's support code methods the plugin doesn't support, recorded as the others are (so the
 * error is at the call, in every mode), each with what to use instead.
 */
const unsupportedMethods = new Map([
  ["setDefaultTimeout", "set Vitest's testTimeout and hookTimeout instead"],
  [
    "setWorldConstructor",
    "make the World with defineSupport's world function instead",
  ],
  [
    "setParallelCanAssign",
    "Vitest decides which worker runs each feature file",
  ],
]);

/** A support code call: its method, what the user called (`SupportCall["label"]`), its recorded stack. */
interface Call {
  method: string;
  label: SupportCall["label"];
  stack: SupportCall["stack"];
}

/** The user's error at `call`: `message`, its frames the call's. */
const errorAt = (call: Call, message: string, cause?: unknown) =>
  userError(message, { stack: call.stack, cause });

/**
 * `error` without its frames (a copy: its prototype, its own properties, `stack` `""`), anything
 * else as it is: cucumber's error as a cause, its frames cucumber's and the builder's (the place is
 * the call's, the error's own frames).
 */
const withoutFrames = (error: unknown) => {
  if (!(error instanceof Error)) {
    return error;
  }
  const { stack, ...descriptors } = Object.getOwnPropertyDescriptors(error);
  return Object.create(Object.getPrototypeOf(error) as object | null, {
    ...descriptors,
    stack: { value: "", configurable: true, writable: true },
  }) as Error;
};

/**
 * The error for a definition cucumber refuses (`call`'s): its sentence, cucumber's error its cause
 * (its whole message: an expression's quotes it, its pointer under it), without its frames.
 */
const definitionError = (call: Call, cause: unknown) =>
  errorAt(call, `${call.method} can't be defined`, withoutFrames(cause));

/** A step hook's `tags` (`call`'s) compiled, or the error at the call. */
const tagsOf = (tags: string, call: Call, compileTags: TagCompiler) => {
  try {
    return compileTags(tags);
  } catch (error) {
    throw definitionError(call, error);
  }
};

/**
 * A parameter type's transformer as cucumber calls it (`this` the World, then the match's groups):
 * a `"@lotun/vitest-cucumber"` call's function given the World first instead, no `this`; anything
 * else as it is.
 */
const transformerOf = (
  transformer: unknown,
  convention: SupportCall["convention"],
) => {
  if (
    convention === "@lotun/vitest-cucumber" &&
    typeof transformer === "function"
  ) {
    const code = transformer as Code;
    return function (this: unknown, ...match: string[]) {
      return code.call(undefined, this, ...match);
    };
  }
  return transformer as ((...match: string[]) => unknown) | undefined;
};

/**
 * Builds the support code from `calls`, in order. Throws the user's error for a call it refuses, at
 * the call (one cucumber refuses as it builds: `definitionError`); anything else cucumber throws as
 * it builds, `the support code can't be built` (its cause cucumber's error).
 */
export const buildSupportCode = (
  calls: readonly SupportCall[],
  {
    newId = IdGenerator.uuid(),
    compileTags = {},
    parameterTypes = [],
  }: {
    /** The messages' ids. Default: random UUIDs. */
    newId?: IdGenerator.NewId;
    /** A hook's tags' compiler, by its call's convention. Default: cucumber's `parse`. */
    compileTags?: Partial<Record<Convention, TagCompiler>>;
    /**
     * The host's own parameter types, as built-in as cucumber's (`./parameterTypes.ts`; Storybook's
     * hosts: `{storybook:story}`, an alias of `{string}`). Default: none.
     */
    parameterTypes?: readonly HostParameterType[];
  } = {},
): SupportCode => {
  const builder = createSupportCodeBuilder({ newId, parameterTypes });
  /** Each call, by the `sourceReference` its definition is given. */
  const calledAt = new Map<SourceReference, Call>();
  const definitions = new Map<unknown, Definition>();
  const beforeStepHooks: StepHook[] = [];
  const afterStepHooks: StepHook[] = [];
  let makeWorld: WorldFactory | undefined;
  let makeContext: ContextFactory | undefined;

  // The last `setDefinitionFunctionWrapper`'s, as cucumber keeps one (unchecked, as cucumber takes it).
  const wrapper = calls.findLast(
    ({ method }) => method === "setDefinitionFunctionWrapper",
  )?.args[0] as ((code: Code, wrapperOptions: unknown) => Code) | undefined;

  /** Cucumber's `wrapCode` (a `"@cucumber/cucumber"` definition's): the wrapper's code, with the original's length. */
  const wrap = (
    code: Code,
    convention: Convention,
    wrapperOptions?: unknown,
  ): Code => {
    if (!wrapper || convention !== "@cucumber/cucumber") {
      return code;
    }
    const wrapped = wrapper(code, wrapperOptions);
    if (wrapped !== code) {
      Object.defineProperty(wrapped, "length", { value: code.length });
    }
    return wrapped;
  };

  /** A function of the definition's own, which core keeps as its `fn`, with the code's length. */
  const handleOf = (definition: Definition): Code => {
    const handle = function (this: unknown, ...args: unknown[]) {
      return definition.code.apply(this, args);
    };
    Object.defineProperty(handle, "length", { value: definition.code.length });
    definitions.set(handle, definition);
    return handle;
  };

  for (const {
    method,
    args,
    location,
    stack,
    label,
    convention = "@lotun/vitest-cucumber",
    DataTable,
  } of calls) {
    const compile = compileTags[convention] ?? parse;
    try {
      // Its line only, as cucumber writes a definition's (`getDefinitionLineAndUri`).
      const uri = location?.uri ?? "unknown";
      const line = location?.line ?? 0;
      const sourceReference: SourceReference = { uri, location: { line } };
      const call: Call = { method, label, stack };
      calledAt.set(sourceReference, call);
      /** Throws the error at the call for its first invalid argument, if any. */
      const validate = (
        validated: Parameters<typeof invalidArgument>[0]["args"],
        fnName: Parameters<typeof invalidArgument>[0]["fnName"],
      ) => {
        const problem = invalidArgument({ args: validated, fnName, method });
        if (problem !== undefined) {
          throw errorAt(call, problem);
        }
      };
      const instead = unsupportedMethods.get(method);
      if (instead !== undefined) {
        throw errorAt(call, `${method} isn't supported, ${instead}`);
      }
      /** A hook's `(options, code)`, `(code)` or, with tags, `(tags, code)`, as cucumber reads them. */
      const hookArgs = (withTags: boolean) => {
        let [options, code] = args as [unknown, unknown];
        if (withTags && typeof options === "string") {
          options = { tags: options };
        } else if (typeof options === "function") {
          code = options;
          options = {};
        }
        return { options: options as Options, code: code as Code };
      };

      if (stepMethods.has(method)) {
        const [pattern] = args;
        let [, options, code] = args as [unknown, unknown, unknown];
        if (typeof options === "function") {
          code = options;
          options = {};
        }
        validate({ code, pattern, options: options as Options }, "defineStep");
        const { timeout, wrapperOptions } = options as Options;
        builder.step({
          pattern: pattern as string | RegExp,
          fn: handleOf({
            code: wrap(code as Code, convention, wrapperOptions),
            timeout: timeoutOf(timeout, convention),
            convention,
            ...(DataTable && { DataTable }),
          }),
          sourceReference,
        });
      } else if (method === "Before" || method === "After") {
        const { options, code } = hookArgs(true);
        validate({ code, options }, "defineTestCaseHook");
        const hook = {
          fn: handleOf({
            code: wrap(code, convention),
            timeout: timeoutOf(options.timeout, convention),
            convention,
          }),
          name: options.name as string | undefined,
          tags: options.tags as string | undefined,
          compileTags: compile,
          sourceReference,
        };
        if (method === "Before") {
          builder.beforeHook(hook);
        } else {
          builder.afterHook(hook);
        }
      } else if (method === "BeforeStep" || method === "AfterStep") {
        const { options, code } = hookArgs(true);
        validate({ code, options }, "defineTestStepHook");
        // `null` and `""` no filter, as cucumber's (`PickleTagFilter`): the validation lets both by.
        const tags: unknown = options.tags;
        (method === "BeforeStep" ? beforeStepHooks : afterStepHooks).push({
          code: wrap(code, convention),
          timeout: timeoutOf(options.timeout, convention),
          convention,
          ...(typeof tags === "string" &&
            tags !== "" && { tags: tagsOf(tags, call, compile) }),
        });
      } else if (method === "BeforeAll" || method === "AfterAll") {
        const { options, code } = hookArgs(false);
        validate({ code, options }, "defineTestRunHook");
        const hook = {
          fn: handleOf({
            code: wrap(code, convention),
            timeout: timeoutOf(options.timeout, convention),
            convention,
          }),
          name: options.name as string | undefined,
          sourceReference,
        };
        if (method === "BeforeAll") {
          builder.beforeAllHook(hook);
        } else {
          builder.afterAllHook(hook);
        }
      } else if (method === "defineParameterType") {
        const {
          name,
          regexp,
          transformer,
          useForSnippets,
          preferForRegexpMatch,
        } = args[0] as Options;
        builder.parameterType({
          name: name as string,
          regexp: regexp as RegExp | string | RegExp[] | string[],
          transformer: transformerOf(transformer, convention),
          // Cucumber's defaults (`build_parameter_type.ts`).
          useForSnippets:
            typeof useForSnippets === "boolean" ? useForSnippets : true,
          preferForRegexpMatch:
            typeof preferForRegexpMatch === "boolean"
              ? preferForRegexpMatch
              : false,
          sourceReference,
        });
      } else if (method === "setDefinitionFunctionWrapper") {
        // Read before the calls (`wrapper`): it wraps the definitions before it too.
      } else if (method === "world") {
        // The host's own (the plugin's `defineSupport`): checked there.
        makeWorld = args[0] as WorldFactory;
      } else if (method === "context") {
        // The host's own (the plugin's `defineSupport`): checked there.
        makeContext = args[0] as ContextFactory;
      } else {
        throw new RuntimeError(`no support code method "${method}"`);
      }
    } catch (error) {
      // Anything else thrown at the call (not the runtime's own errors, which say where): the
      // call's frames, as node mode has it (a V8 stack's first line, its own `Error`, replaced by
      // the error's; a Firefox or Safari one has none: `stackAtCall`).
      if (
        runtimeErrorKind(error) === undefined &&
        error instanceof Error &&
        error.stack &&
        stack
      ) {
        error.stack = stackAtCall(`${error.name}: ${error.message}`, stack);
      }
      throw error;
    }
  }

  /**
   * The support code, built: cucumber compiles each definition here. One it refuses is the error at
   * its call (`calledAt`); anything else, cucumber's error the cause of the runtime's.
   */
  const build = () => {
    try {
      return builder.build();
    } catch (error) {
      const call =
        error instanceof DefinitionError
          ? calledAt.get(error.sourceReference)
          : undefined;
      if (error instanceof DefinitionError && call) {
        throw definitionError(call, error.cause);
      }
      throw userError("the support code can't be built", { cause: error });
    }
  };
  const library = build();
  return {
    library,
    query: createQuery(library.toEnvelopes()),
    definitionOf: (fn) => {
      const definition = definitions.get(fn);
      if (!definition) {
        throw new RuntimeError("a definition the support code didn't define");
      }
      return definition;
    },
    beforeStepHooks,
    afterStepHooks,
    ...(makeWorld && { makeWorld }),
    ...(makeContext && { makeContext }),
  };
};
