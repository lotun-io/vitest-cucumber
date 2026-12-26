// The support code, built from its calls (`Given`, `Before`, …, as a host's support code made
// them: each one's method, its arguments and where it was made), as cucumber 13.3.0's builder
// builds it (`lib/support_code_library_builder/index.ts`): each call, in order, does what its method
// says (`./supportCalls.ts`), then core builds its library (`./supportCodeBuilder.ts`, a port of
// `@cucumber/core`'s builder: a definition it refuses is that definition's error, at its call).
//
// - A call's arguments are read by its convention's rules (`SupportCall["convention"]`,
//   `./conventions.ts`: the caller's, a preset's or its own), its location is the host's
//   (`SupportCall["location"]`), its errors point at it (`./callErrors.ts`).
// - The definition function wrapper (`setDefinitionFunctionWrapper`'s, the last call's) applies to
//   every definition of a convention that has it wrapped, before or after it, as cucumber applies it
//   as it finalizes.
// Anywhere.
import type { SourceReference } from "@cucumber/messages";
import type { HostParameterType } from "../../types/runtimeEnvironment.ts";
import type {
  Code,
  Definition,
  SupportCall,
  SupportCode,
} from "../../types/supportCode.ts";
import { RuntimeError } from "../../utils/errors.ts";
import { IdGenerator } from "../../utils/idGenerator.ts";
import { type CallPlace, definitionError, placeAt } from "./callErrors.ts";
import type { conventionRules } from "./conventions.ts";
import {
  type ReadCall,
  supportCalls,
  type SupportCodeParts,
} from "./supportCalls.ts";
import {
  createSupportCodeBuilder,
  DefinitionError,
} from "./supportCodeBuilder.ts";
import { createSupportQuery } from "./supportQuery.ts";

/** A function of its own that calls `code`, with `length` (cucumber's `arity`, `util-arity`'s). */
const functionOf = (code: Code, length: number): Code => {
  const own = function (this: unknown, ...args: unknown[]) {
    return code.apply(this, args);
  };
  Object.defineProperty(own, "length", { value: length });
  return own;
};

/**
 * Cucumber's `wrapCode`, by the last `setDefinitionFunctionWrapper` call's wrapper (unchecked, as
 * cucumber takes it): the wrapper's code in a function of the definition's own, with the original's
 * length, never the wrapper's function's, which may be one for every definition.
 */
const wrapperOf = (calls: readonly SupportCall[]): SupportCodeParts["wrap"] => {
  const wrapper = calls.findLast(
    ({ method }) => method === "setDefinitionFunctionWrapper",
  )?.args[0] as ((code: Code, wrapperOptions: unknown) => Code) | undefined;
  return (code, wrapperOptions) => {
    const wrapped = wrapper ? wrapper(code, wrapperOptions) : code;
    return wrapped === code ? code : functionOf(wrapped, code.length);
  };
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
    newId?: () => string;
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
  const calledAt = new Map<SourceReference, CallPlace>();
  const definitions = new Map<unknown, Definition>();
  const parts: SupportCodeParts = {
    builder,
    beforeStepHooks: [],
    afterStepHooks: [],
    settings: {},
    worldMakers: new Map(),
    contextMakers: new Map(),
    parameterTypes: new Map(),
    named: new Map(),
    coordinator,
    wrap: wrapperOf(calls),
    handleOf: (definition) => {
      const handle = functionOf(definition.code, definition.code.length);
      definitions.set(handle, definition);
      return handle;
    },
  };

  for (const { location, ...made } of calls) {
    const define = Object.hasOwn(supportCalls, made.method)
      ? supportCalls[made.method]
      : undefined;
    // Its line only, as cucumber writes a definition's (`getDefinitionLineAndUri`).
    const sourceReference: SourceReference = {
      uri: location?.uri ?? "unknown",
      location: { line: location?.line ?? 0 },
    };
    const call: ReadCall = {
      ...made,
      stack: made.stack,
      rules: rulesOf(made.convention),
      sourceReference,
    };
    calledAt.set(sourceReference, call);
    if (!define) {
      throw new RuntimeError(`no support code method "${call.method}"`, {
        kind: "internal",
      });
    }
    try {
      define(call, parts);
    } catch (error) {
      placeAt(call, error);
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
      throw new RuntimeError("the support code can't be built", {
        kind: "user",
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
        throw new RuntimeError("a definition the support code didn't define", {
          kind: "internal",
        });
      }
      return definition;
    },
    beforeStepHooks: parts.beforeStepHooks,
    afterStepHooks: parts.afterStepHooks,
    settings: parts.settings,
    worldMakers: parts.worldMakers,
    contextMakers: parts.contextMakers,
    parameterTypes: parts.parameterTypes,
    named: parts.named,
  };
};
