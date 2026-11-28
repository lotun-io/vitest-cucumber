// The support code, built from the calls the support code made to the plugin's `@cucumber/cucumber`
// stand-in, read as cucumber 13.3.0's builder reads them (`lib/support_code_library_builder/index.ts`),
// with its validation (`./validateArguments.ts`). Steps, `Before`/`After`, `BeforeAll`/`AfterAll`
// and parameter types go to the plugin's port of the builder of cucumber's composition library,
// `@cucumber/core` (`./supportCodeBuilder.ts`: a definition cucumber refuses as it builds is that
// definition's error, made the plugin's at its call here). What core doesn't have stays here, for
// the runtime (`./runner.ts`,
// `./testCaseRunner.ts`): `BeforeStep` and `AfterStep`, each definition's timeout and wrapper options,
// the definition function wrapper (applied to every definition, as cucumber does), whether its code
// takes the World as its first argument (`./thisFirst.ts`: read from the code as written, before
// its wrapper) and the World class
// (the default timeout is the host's: `setDefaultTimeout` isn't supported, refused here with
// `setParallelCanAssign`). Each
// call's location comes from its recorded stack, source-mapped (browser mode: by main).
import type { IdGenerator, SourceReference } from "@cucumber/messages";
import { parse } from "@cucumber/tag-expressions";
import type { RuntimeEnvironment } from "../../types/runtimeEnvironment.ts";
import type {
  Code,
  Definition,
  StepHook,
  SupportCall,
  SupportCode,
  WorldConstructor,
} from "../../types/supportCode.ts";
import { cucumberExpressionReason } from "../../utils/cucumberExpressionReason.ts";
import { locatedError, pluginError } from "../../utils/errors.ts";
import { createQuery } from "./query.ts";
import {
  createSupportCodeBuilder,
  DefinitionError,
} from "./supportCodeBuilder.ts";
import { takesFirst } from "./thisFirst.ts";
import { validateArguments } from "./validateArguments.ts";

type Options = Record<string, unknown>;

const stepMethods = new Set(["Given", "When", "Then", "defineStep"]);

/**
 * Cucumber's support code methods the plugin doesn't support, recorded as the others are (so the
 * error has the call's location, in every mode), each with what to use instead.
 */
const unsupportedMethods = new Map([
  ["setDefaultTimeout", "set Vitest's testTimeout and hookTimeout instead"],
  [
    "setParallelCanAssign",
    "Vitest decides which worker runs each feature file",
  ],
]);

/**
 * The plugin's error for a definition cucumber refuses (`method`'s, called at `where`): cucumber's
 * reason (an expression's: the line under its pointer), the call on a line of its own.
 */
const definitionError = (method: string, where: string, cause: unknown) =>
  locatedError(
    `${method} can't be defined (${cucumberExpressionReason(cause)})`,
    [where],
  );

/** A step hook's `tags` (`method`'s, called at `where`) parsed, or the plugin's error at the call. */
const tagsOf = (method: string, tags: string, where: string) => {
  try {
    return parse(tags);
  } catch (error) {
    throw definitionError(method, where, error);
  }
};

/**
 * Builds the support code from `calls`, in order. `wrapper` is `setDefinitionFunctionWrapper`'s
 * function, if any; `expressionOf` the host's rewrite of a step's cucumber expression. Throws the
 * plugin's error for a call it refuses, at the call (one cucumber refuses as it builds:
 * `definitionError`); anything else cucumber throws as it builds, `the support code can't be built`
 * (its cause cucumber's error).
 */
export const buildSupportCode = (
  calls: readonly SupportCall[],
  {
    newId,
    wrapper,
    expressionOf = (expression) => expression,
  }: {
    newId: IdGenerator.NewId;
    wrapper?: (code: Code, wrapperOptions: unknown) => Code;
    /** The host's rewrite of a step's cucumber expression (`RuntimeEnvironment["expressionOf"]`). */
    expressionOf?: RuntimeEnvironment["expressionOf"];
  },
): SupportCode => {
  const builder = createSupportCodeBuilder(newId);
  /** Each call's method and place, by the `sourceReference` its definition is given. */
  const calledAt = new Map<
    SourceReference,
    { method: string; where: string }
  >();
  const definitions = new Map<unknown, Definition>();
  const beforeStepHooks: StepHook[] = [];
  const afterStepHooks: StepHook[] = [];
  let World: WorldConstructor | undefined;

  /** Cucumber's `wrapCode`: the wrapper's code, with the original's length. */
  const wrap = (code: Code, wrapperOptions?: unknown): Code => {
    if (!wrapper) {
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

  for (const { method, args, location, stack } of calls) {
    try {
      // Its line only, as cucumber writes a definition's (`getDefinitionLineAndUri`).
      const uri = location?.uri ?? "unknown";
      const line = location?.line ?? 0;
      const sourceReference: SourceReference = { uri, location: { line } };
      const where = `${uri}:${String(line)}`;
      calledAt.set(sourceReference, { method, where });
      const instead = unsupportedMethods.get(method);
      if (instead !== undefined) {
        throw locatedError(`${method} isn't supported, ${instead}`, [where]);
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
        validateArguments({
          args: { code, pattern, options: options as Options },
          fnName: "defineStep",
          method,
          location: where,
        });
        const { timeout, wrapperOptions } = options as Options;
        // A cucumber expression as its host has it (a Storybook host's placeholders rewritten).
        const compiled =
          typeof pattern === "string" ? expressionOf(pattern) : undefined;
        builder.step({
          pattern: compiled ?? (pattern as RegExp),
          fn: handleOf({
            code: wrap(code as Code, wrapperOptions),
            timeout: timeout as number | undefined,
            thisFirst: takesFirst(code as Code, "world"),
          }),
          sourceReference,
        });
      } else if (method === "Before" || method === "After") {
        const { options, code } = hookArgs(true);
        validateArguments({
          args: { code, options },
          fnName: "defineTestCaseHook",
          method,
          location: where,
        });
        const hook = {
          fn: handleOf({
            code: wrap(code),
            timeout: options.timeout as number | undefined,
            thisFirst: takesFirst(code, "world"),
          }),
          name: options.name as string | undefined,
          tags: options.tags as string | undefined,
          sourceReference,
        };
        if (method === "Before") {
          builder.beforeHook(hook);
        } else {
          builder.afterHook(hook);
        }
      } else if (method === "BeforeStep" || method === "AfterStep") {
        const { options, code } = hookArgs(true);
        validateArguments({
          args: { code, options },
          fnName: "defineTestStepHook",
          method,
          location: where,
        });
        // `null` and `""` no filter, as cucumber's (`PickleTagFilter`): the validation lets both by.
        const tags: unknown = options.tags;
        (method === "BeforeStep" ? beforeStepHooks : afterStepHooks).push({
          code: wrap(code),
          timeout: options.timeout as number | undefined,
          thisFirst: takesFirst(code, "world"),
          ...(typeof tags === "string" &&
            tags !== "" && { tags: tagsOf(method, tags, where) }),
        });
      } else if (method === "BeforeAll" || method === "AfterAll") {
        const { options, code } = hookArgs(false);
        validateArguments({
          args: { code, options },
          fnName: "defineTestRunHook",
          method,
          location: where,
        });
        const hook = {
          fn: handleOf({
            code: wrap(code),
            timeout: options.timeout as number | undefined,
            thisFirst: takesFirst(code, "context"),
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
          transformer: transformer as
            ((...match: string[]) => unknown) | undefined,
          // Cucumber's defaults (`build_parameter_type.ts`).
          useForSnippets:
            typeof useForSnippets === "boolean" ? useForSnippets : true,
          preferForRegexpMatch:
            typeof preferForRegexpMatch === "boolean"
              ? preferForRegexpMatch
              : false,
          sourceReference,
        });
      } else if (method === "setWorldConstructor") {
        // The user's class, as cucumber takes it (unchecked).
        World = args[0] as WorldConstructor;
      } else {
        throw pluginError(`no support code method "${method}"`, {
          internal: true,
        });
      }
    } catch (error) {
      // An error at the call, as node mode has it: the call's frames (its first line, the stack's
      // own `Error`, replaced by the error's). Not the plugin's located errors (`locatedError`),
      // which have none: their message says where.
      if (error instanceof Error && error.stack && stack) {
        error.stack = [
          `${error.name}: ${error.message}`,
          ...stack.split("\n").slice(1),
        ].join("\n");
      }
      throw error;
    }
  }

  /**
   * The support code, built: cucumber compiles each definition here. One it refuses is the plugin's
   * error at its call (`calledAt`); anything else, cucumber's error under the plugin's.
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
        throw definitionError(call.method, call.where, error.cause);
      }
      throw pluginError("the support code can't be built", {
        quiet: true,
        cause: error,
      });
    }
  };
  const library = build();
  return {
    library,
    query: createQuery(library.toEnvelopes()),
    definitionOf: (fn) => {
      const definition = definitions.get(fn);
      if (!definition) {
        throw pluginError("a definition the support code didn't define", {
          internal: true,
        });
      }
      return definition;
    },
    beforeStepHooks,
    afterStepHooks,
    ...(World && { World }),
  };
};
