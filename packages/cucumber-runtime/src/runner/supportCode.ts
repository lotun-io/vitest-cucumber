// The support code, built from its calls (`Given`, `Before`, …, as a host's support code made
// them: each one's method, its arguments and where it was made), as cucumber 13.3.0's builder
// builds it (`lib/support_code_library_builder/index.ts`). Each call's arguments are read and
// checked by its convention's rules (`SupportCall["convention"]`, `./conventions.ts`: the
// caller's; a preset's, cucumber's reading and validation, `../presets/cucumberArguments.ts`, or
// built on it). What a reader throws (`readBy`): the user's error (`runtimeUserError`) gets the
// call's frames; the runtime's own bug (`RuntimeError`) passes; anything else is a bug of the
// reader's, a `RuntimeError` naming it, its cause what was thrown.
//
// Steps, `Before`/`After`, `BeforeAll`/`AfterAll` and parameter types go to the plugin's port of
// the builder of cucumber's composition library, `@cucumber/core` (`./supportCodeBuilder.ts`: a
// definition cucumber refuses as it builds is that definition's error, made the runtime's at its
// call here). A refused call is the user's error at the call (`runtimeUserError`: its frames the
// call's recorded stack; cucumber's own error, a definition it refuses, the cause, without its
// frames).
//
// What core doesn't have stays here, for the runtime (`./runner.ts`, `./testCaseRunner.ts`):
// - `BeforeStep` and `AfterStep` (with their tag expression as written and their place, which a
//   host's `aroundStepHook` gets: they have no message);
// - each definition's timeout (negative, none: as its convention reads its `timeout` option) and
//   wrapper options;
// - the definition function wrapper (`setDefinitionFunctionWrapper`'s, the last call's: applied to
//   every definition of a convention that has it wrapped, before or after it, as cucumber applies
//   it as it finalizes, each definition's code a function of its own with the original's length);
// - how its code is called (its call's convention's rules, kept on its definition for the runner);
// - the settings calls' (`makeWorld`, `setWorldConstructor`, `makeContext`, `setDefaultTimeout`,
//   `setParallelCanAssign`), each read by its convention's reader, which takes it or refuses it
//   (`../presets/settingsArguments.ts`): the last call's value, whatever its convention;
// - where what runs as no definition was defined (`SupportCode["places"]`, a host's timeout's
//   frame: `currentDefinition`): the makers' settings calls, each parameter type's call;
// - a BeforeAll or AfterAll hook's target (`on`): a `"COORDINATOR"` one refused at its call where
//   the run has no coordinator (its settings' `Settings["coordinator"]` `false`).
//
// Each call's location is the host's (`SupportCall["location"]`).
import { IdGenerator, type SourceReference } from "@cucumber/messages";
import type { ConventionRules } from "../types/convention.ts";
import type { HostParameterType } from "../types/runtimeEnvironment.ts";
import type {
  Code,
  Definition,
  StepHook,
  SupportCall,
  SupportCode,
  TagCompiler,
} from "../types/supportCode.ts";
import {
  RuntimeError,
  runtimeErrorKind,
  runtimeUserError,
} from "../utils/errors.ts";
import { withHeader } from "../utils/stackFrames.ts";
import type { conventionRules } from "./conventions.ts";
import {
  createSupportCodeBuilder,
  DefinitionError,
} from "./supportCodeBuilder.ts";
import { createSupportQuery } from "./supportQuery.ts";

const stepMethods = new Set(["Given", "When", "Then", "defineStep"]);

/** A support code call: its method, what the user called (`SupportCall["label"]`), its recorded stack. */
interface Call {
  method: string;
  label: SupportCall["label"];
  stack: SupportCall["stack"];
  /** What it defines, as its refusal names it, where that isn't its method: `parameter type {price}`. */
  defines?: string;
}

/** The user's error at `call`: `message`, its frames the call's. */
const errorAt = (call: Call, message: string, cause?: unknown) =>
  runtimeUserError(message, { stack: call.stack, cause });

/** A reader of a convention's (`ConventionRules["parseArguments"]`), by its name. */
type Reader = keyof ConventionRules["parseArguments"];

/**
 * What `convention`'s reader `reader` reads of `call`'s arguments (`read`). What it throws: the
 * user's error at the call, its frames the call's (`withHeader`: none without a recorded stack);
 * the runtime's own bug as it is; anything else, the reader broke: a `RuntimeError` naming it, its
 * cause what was thrown.
 */
const readBy = <T>(
  convention: string,
  reader: Reader,
  call: Call,
  read: () => T,
): T => {
  try {
    return read();
  } catch (error) {
    const kind = runtimeErrorKind(error);
    if (kind === "user") {
      const thrown = error as Error;
      thrown.stack = withHeader(
        call.stack ?? "",
        `${thrown.name}: ${thrown.message}`,
      );
      throw thrown;
    }
    if (kind === "internal") {
      throw error;
    }
    throw new RuntimeError(
      `convention "${convention}"'s parseArguments.${reader} broke reading a ${call.method} call`,
      { cause: error },
    );
  }
};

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
 * The error for a definition cucumber refuses (`call`'s): its sentence (a parameter type by its
 * name, whatever method defined it, else the method), cucumber's error its cause (its whole
 * message: an expression's quotes it, its pointer under it), without its frames.
 */
const definitionError = (call: Call, cause: unknown) =>
  errorAt(
    call,
    `${call.defines ?? call.method} can't be defined`,
    withoutFrames(cause),
  );

/** A step hook's `tags` (`call`'s) compiled, or the error at the call. */
const tagsOf = (tags: string, call: Call, compileTags: TagCompiler) => {
  try {
    return compileTags(tags);
  } catch (error) {
    throw definitionError(call, error);
  }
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
    parameterTypes = [],
    rulesOf,
    coordinator,
  }: {
    /** The messages' ids. Default: random UUIDs. */
    newId?: IdGenerator.NewId;
    /**
     * The host's own parameter types, as built-in as cucumber's (`./parameterTypes.ts`: an alias
     * of `{string}` under another name, say). Default: none.
     */
    parameterTypes?: readonly HostParameterType[];
    /** A convention's rules, by its name (`./conventions.ts`: the caller's). */
    rulesOf: ReturnType<typeof conventionRules>;
    /**
     * Whether the run takes a `"COORDINATOR"` BeforeAll or AfterAll hook (`Settings["coordinator"]`);
     * without, one is refused at its call.
     */
    coordinator: boolean;
  },
): SupportCode => {
  const builder = createSupportCodeBuilder({ newId, parameterTypes });
  /** Each call, by the `sourceReference` its definition is given. */
  const calledAt = new Map<SourceReference, Call>();
  const definitions = new Map<unknown, Definition>();
  const beforeStepHooks: StepHook[] = [];
  const afterStepHooks: StepHook[] = [];
  /** The settings calls', each the last one's (`SupportCode["settings"]`). */
  let settings: SupportCode["settings"] = {};
  /** Where the makers and parameter types were defined (`SupportCode["places"]`). */
  const parameterTypePlaces = new Map<string, SourceReference>();
  const places: SupportCode["places"] = { parameterTypes: parameterTypePlaces };

  // The last `setDefinitionFunctionWrapper`'s, as cucumber keeps one (unchecked, as cucumber takes it).
  const wrapper = calls.findLast(
    ({ method }) => method === "setDefinitionFunctionWrapper",
  )?.args[0] as ((code: Code, wrapperOptions: unknown) => Code) | undefined;

  /**
   * Cucumber's `wrapCode`, where it `applies` (a definition's of a convention that has it
   * `wrapped`): the wrapper's code in a function of the definition's own, with the original's
   * length (cucumber's `arity`, `util-arity`'s): never the wrapper's function's, which may be one
   * for every definition.
   */
  const wrap = (
    code: Code,
    applies: boolean,
    wrapperOptions?: unknown,
  ): Code => {
    if (!wrapper || !applies) {
      return code;
    }
    const wrapped = wrapper(code, wrapperOptions);
    if (wrapped === code) {
      return code;
    }
    const withLength = function (this: unknown, ...args: unknown[]) {
      return wrapped.apply(this, args);
    };
    Object.defineProperty(withLength, "length", { value: code.length });
    return withLength;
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

  for (const { method, args, location, stack, label, convention } of calls) {
    const rules = rulesOf(convention);
    try {
      // Its line only, as cucumber writes a definition's (`getDefinitionLineAndUri`).
      const uri = location?.uri ?? "unknown";
      const line = location?.line ?? 0;
      const sourceReference: SourceReference = { uri, location: { line } };
      const call: Call = { method, label, stack };
      calledAt.set(sourceReference, call);
      const { parseArguments } = rules;
      /** What the call's convention's reader `reader` reads (`parse`) of its arguments (`readBy`). */
      const read = <T>(reader: Reader, parse: () => T) =>
        readBy(convention, reader, call, parse);
      if (stepMethods.has(method)) {
        const { pattern, code, timeout, wrapperOptions } = read("step", () =>
          parseArguments.step(method, args),
        );
        builder.step({
          pattern,
          fn: handleOf({
            code: wrap(code, rules.wrapped, wrapperOptions),
            timeout,
            rules,
          }),
          sourceReference,
        });
      } else if (method === "Before" || method === "After") {
        const { code, timeout, name, tags } = read("scenarioHook", () =>
          parseArguments.scenarioHook(method, args),
        );
        const hook = {
          fn: handleOf({
            code: wrap(code, rules.wrapped),
            timeout,
            rules,
          }),
          name,
          tags,
          compileTags: rules.compileTags,
          sourceReference,
        };
        if (method === "Before") {
          builder.beforeHook(hook);
        } else {
          builder.afterHook(hook);
        }
      } else if (method === "BeforeStep" || method === "AfterStep") {
        const { code, timeout, tags } = read("stepHook", () =>
          parseArguments.stepHook(method, args),
        );
        // `null` and `""` no filter, as cucumber's (`PickleTagFilter`): the validation lets both by.
        (method === "BeforeStep" ? beforeStepHooks : afterStepHooks).push({
          code: wrap(code, rules.wrapped),
          timeout,
          rules,
          sourceReference,
          ...(typeof tags === "string" &&
            tags !== "" && {
              tags: tagsOf(tags, call, rules.compileTags),
              tagExpression: tags,
            }),
        });
      } else if (method === "BeforeAll" || method === "AfterAll") {
        const { code, timeout, name, on } = read("runHook", () =>
          parseArguments.runHook(method, args),
        );
        if (on === "COORDINATOR" && !coordinator) {
          throw errorAt(
            call,
            `${method}({ on: "COORDINATOR" }) isn't supported`,
          );
        }
        const hook = {
          fn: handleOf({
            code: wrap(code, rules.wrapped),
            timeout,
            rules,
            on,
          }),
          name,
          sourceReference,
        };
        if (method === "BeforeAll") {
          builder.beforeAllHook(hook);
        } else {
          builder.afterAllHook(hook);
        }
      } else if (method === "defineParameterType") {
        const parameterType = read("parameterType", () =>
          parseArguments.parameterType(method, args),
        );
        calledAt.set(sourceReference, {
          ...call,
          defines: `parameter type {${String(parameterType.name)}}`,
        });
        builder.parameterType({ ...parameterType, sourceReference });
        parameterTypePlaces.set(parameterType.name, sourceReference);
      } else if (method === "setDefinitionFunctionWrapper") {
        // Read before the calls (`wrapper`): it wraps the definitions before it too.
      } else if (method === "makeWorld" || method === "setWorldConstructor") {
        settings = {
          ...settings,
          ...read("makeWorld", () => parseArguments.makeWorld(method, args)),
        };
        places.makeWorld = sourceReference;
      } else if (method === "makeContext") {
        settings = {
          ...settings,
          ...read("makeContext", () =>
            parseArguments.makeContext(method, args),
          ),
        };
        places.makeContext = sourceReference;
      } else if (method === "setDefaultTimeout") {
        settings = {
          ...settings,
          ...read("defaultTimeouts", () =>
            parseArguments.defaultTimeouts(method, args),
          ),
        };
      } else if (method === "setParallelCanAssign") {
        settings = {
          ...settings,
          ...read("parallelCanAssign", () =>
            parseArguments.parallelCanAssign(method, args),
          ),
        };
      } else {
        throw new RuntimeError(`no support code method "${method}"`);
      }
    } catch (error) {
      // Anything else thrown at the call (not the runtime's own errors, which say where; the user's
      // definition function wrapper's, as it wraps the call's code): the call's frames, as node
      // mode has it (a V8 stack's first line, its own `Error`, replaced by
      // the error's; a Firefox or Safari one has none: `withHeader`).
      if (
        runtimeErrorKind(error) === undefined &&
        error instanceof Error &&
        error.stack &&
        stack
      ) {
        error.stack = withHeader(stack, `${error.name}: ${error.message}`);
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
      throw runtimeUserError("the support code can't be built", {
        cause: error,
      });
    }
  };
  const library = build();
  return {
    library,
    query: createSupportQuery(library.toEnvelopes()),
    definitionOf: (fn) => {
      const definition = definitions.get(fn);
      if (!definition) {
        throw new RuntimeError("a definition the support code didn't define");
      }
      return definition;
    },
    beforeStepHooks,
    afterStepHooks,
    settings,
    places,
  };
};
