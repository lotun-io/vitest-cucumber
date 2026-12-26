// What each support code call does, by its method (`supportCalls`): its arguments read and checked by
// its convention's rules (`ConventionRules["parseArguments"]`), what it defines put into the support
// code being built (`SupportCodeParts`, `./supportCode.ts`). One function per kind of call:
//
// - a step, `Before`/`After`, `BeforeAll`/`AfterAll`, a parameter type: the builder's
//   (`./supportCodeBuilder.ts`, core's);
// - `BeforeStep`, `AfterStep`: kept here, core has none (with their tag expression as written and
//   their place, which a host's `around` gets: they have no message);
// - a builder's makers (`makeWorld`, `makeContext`; its `SupportCall["builder"]`: an extension's,
//   none the project's), one of each; `setWorldConstructor`, cucumber's way to write a World's maker,
//   replaces the one before, as cucumber's does, and may be replaced;
// - the settings calls (`setDefaultTimeout`, `setParallelCanAssign`): the last call's value;
// - what a builder extends, by the names it gives (`extend(extension, name)`: a name once per
//   builder, one extension under several), read whatever the convention. The host records an
//   extension's calls only once something extends it: they're taken as given.
//
// A maker or a setting its reader ignores (`{}`) leaves the one before.
//
// A definition keeps what the runner needs to call its code: its convention's rules, its builder, its
// own timeout as its call wrote it (its convention's `timeoutOf` asked each time it runs).
// Anywhere.
import type { SourceReference } from "@cucumber/messages";
import type {
  ConventionRules,
  RunHookTarget,
  WrittenTimeout,
} from "../../types/convention.ts";
import type {
  Code,
  ContextFactory,
  Definition,
  MakerCall,
  OwnTimeout,
  ParameterTypeCall,
  StepHook,
  SupportCall,
  SupportCode,
  WorldFactory,
} from "../../types/supportCode.ts";
import {
  type CallPlace,
  definitionError,
  errorAt,
  readBy,
} from "./callErrors.ts";
import type {
  createSupportCodeBuilder,
  TestCaseHookOptions,
} from "./supportCodeBuilder.ts";

/** The support code as its calls build it. */
export interface SupportCodeParts {
  builder: ReturnType<typeof createSupportCodeBuilder>;
  beforeStepHooks: StepHook[];
  afterStepHooks: StepHook[];
  /** The settings calls' values, each the last one's. */
  settings: SupportCode["settings"];
  /** Each builder's makers. */
  worldMakers: Map<object | undefined, MakerCall<WorldFactory>>;
  contextMakers: Map<object | undefined, MakerCall<ContextFactory>>;
  /** Each parameter type's call, by its name. */
  parameterTypes: Map<string, ParameterTypeCall>;
  /** What each builder extends, by its names. */
  named: Map<object | undefined, Map<string, object>>;
  /** Whether the run takes a `"COORDINATOR"` hook (`Settings["coordinator"]`). */
  coordinator: boolean;
  /**
   * `code` in the definition function wrapper's, if there's one (`setDefinitionFunctionWrapper`),
   * given the definition's `wrapperOptions`.
   */
  wrap: (code: Code, wrapperOptions?: unknown) => Code;
  /** The function core keeps for a definition, which finds it again (`SupportCode["definitionOf"]`). */
  handleOf: (definition: Definition) => Code;
}

/** A call being read. */
export interface ReadCall
  extends CallPlace, Pick<SupportCall, "args" | "convention" | "builder"> {
  /** Its convention's. */
  rules: ConventionRules;
  sourceReference: SourceReference;
}

/** A reader of a convention's (`ConventionRules["parseArguments"]`), by its name. */
type Reader = keyof ConventionRules["parseArguments"];

/** What `call`'s convention's reader `reader` reads (`parse`) of its arguments. */
const read = <T>(call: ReadCall, reader: Reader, parse: () => T) =>
  readBy(call.convention, `parseArguments.${reader}`, call, parse);

/** A definition's own timeout, `written` in its call. */
const ownTimeoutOf =
  (call: ReadCall, written: WrittenTimeout): OwnTimeout =>
  () =>
    written === undefined
      ? undefined
      : readBy(call.convention, "timeoutOf", call, () =>
          call.rules.timeoutOf(written, call.method),
        );

/** A step's or hook's definition, `code` wrapped where its convention's are. */
const definitionOf = (
  call: ReadCall,
  { wrap }: SupportCodeParts,
  {
    code,
    timeout,
    wrapperOptions,
    on,
  }: {
    code: Code;
    timeout: WrittenTimeout;
    wrapperOptions?: unknown;
    on?: RunHookTarget;
  },
): Definition => {
  const { rules, builder } = call;
  return {
    code: rules.wrapped ? wrap(code, wrapperOptions) : code,
    ownTimeout: ownTimeoutOf(call, timeout),
    rules,
    ...(builder && { builder }),
    ...(on && { on }),
  };
};

type DefineCall = (call: ReadCall, parts: SupportCodeParts) => void;

const step: DefineCall = (call, parts) => {
  const { method, args, rules, sourceReference } = call;
  const { pattern, ...definition } = read(call, "step", () =>
    rules.parseArguments.step(method, args),
  );
  parts.builder.step({
    pattern,
    fn: parts.handleOf(definitionOf(call, parts, definition)),
    sourceReference,
  });
};

const scenarioHook =
  (kind: "Before" | "After"): DefineCall =>
  (call, parts) => {
    const { method, args, rules, sourceReference } = call;
    const { name, tags, ...definition } = read(call, "scenarioHook", () =>
      rules.parseArguments.scenarioHook(method, args),
    );
    const hook: TestCaseHookOptions = {
      fn: parts.handleOf(definitionOf(call, parts, definition)),
      name,
      tags,
      compileTags: rules.compileTags,
      sourceReference,
    };
    parts.builder[kind === "Before" ? "beforeHook" : "afterHook"](hook);
  };

/** A step hook's `tags` compiled, or the error at its call. */
const compiledTags = (tags: string, call: ReadCall) => {
  try {
    return call.rules.compileTags(tags);
  } catch (error) {
    throw definitionError(call, error);
  }
};

const stepHook =
  (kind: "BeforeStep" | "AfterStep"): DefineCall =>
  (call, parts) => {
    const { method, args, rules, sourceReference } = call;
    const { tags, ...definition } = read(call, "stepHook", () =>
      rules.parseArguments.stepHook(method, args),
    );
    const hooks =
      kind === "BeforeStep" ? parts.beforeStepHooks : parts.afterStepHooks;
    hooks.push({
      ...definitionOf(call, parts, definition),
      sourceReference,
      // `null` and `""` no filter, as cucumber's (`PickleTagFilter`): the validation lets both by.
      ...(typeof tags === "string" &&
        tags !== "" && {
          tags: compiledTags(tags, call),
          tagExpression: tags,
        }),
    });
  };

const runHook =
  (kind: "BeforeAll" | "AfterAll"): DefineCall =>
  (call, parts) => {
    const { method, args, rules, sourceReference } = call;
    const { name, ...definition } = read(call, "runHook", () =>
      rules.parseArguments.runHook(method, args),
    );
    if (definition.on === "COORDINATOR" && !parts.coordinator) {
      throw errorAt(call, `${method}({ on: "COORDINATOR" }) isn't supported`);
    }
    parts.builder[kind === "BeforeAll" ? "beforeAllHook" : "afterAllHook"]({
      fn: parts.handleOf(definitionOf(call, parts, definition)),
      name,
      sourceReference,
    });
  };

const parameterType: DefineCall = (call, parts) => {
  const { method, args, rules, builder, sourceReference } = call;
  const { timeout, ...definition } = read(call, "parameterType", () =>
    rules.parseArguments.parameterType(method, args),
  );
  call.defines = `parameter type {${String(definition.name)}}`;
  parts.builder.parameterType({ ...definition, sourceReference });
  parts.parameterTypes.set(definition.name, {
    transforms: definition.transformer !== undefined,
    ownTimeout: ownTimeoutOf(call, timeout),
    sourceReference,
    rules,
    builder,
  });
};

/**
 * Keeps `make`, the maker `call` gives its builder, in `makers` (none: the call is ignored). A
 * second one is an error, but where either is `setWorldConstructor`'s: the later one then.
 */
const keepMaker = <Make>(
  call: ReadCall,
  makers: Map<object | undefined, MakerCall<Make>>,
  make: Make | undefined,
  timeout: WrittenTimeout,
) => {
  const { method, builder, sourceReference } = call;
  if (!make) {
    return;
  }
  if (
    method !== "setWorldConstructor" &&
    makers.get(builder)?.method === method
  ) {
    throw errorAt(
      call,
      `${method} can't be called twice for one builder, call it once`,
    );
  }
  makers.set(builder, {
    method,
    make,
    sourceReference,
    ownTimeout: ownTimeoutOf(call, timeout),
  });
};

const worldMaker: DefineCall = (call, { worldMakers }) => {
  const { method, args, rules } = call;
  const { makeWorld, timeout } = read(call, "makeWorld", () =>
    rules.parseArguments.makeWorld(method, args),
  );
  keepMaker(call, worldMakers, makeWorld, timeout);
};

const contextMaker: DefineCall = (call, { contextMakers }) => {
  const { method, args, rules } = call;
  const { makeContext, timeout } = read(call, "makeContext", () =>
    rules.parseArguments.makeContext(method, args),
  );
  keepMaker(call, contextMakers, makeContext, timeout);
};

const setting =
  (reader: "timeouts" | "parallelCanAssign"): DefineCall =>
  (call, { settings }) => {
    const { method, args, rules } = call;
    Object.assign(
      settings,
      read(call, reader, () => rules.parseArguments[reader](method, args)),
    );
  };

const extend: DefineCall = (call, { named }) => {
  const {
    args: [extension, name],
    builder,
  } = call;
  if (
    (typeof extension !== "object" && typeof extension !== "function") ||
    extension === null
  ) {
    throw errorAt(
      call,
      "extend's first argument should be its extension (an object)",
    );
  }
  if (typeof name !== "string") {
    throw errorAt(
      call,
      "extend's second argument should be the extension's name (a string)",
    );
  }
  const own = named.get(builder) ?? new Map<string, object>();
  if (own.has(name)) {
    throw errorAt(
      call,
      `extend's name "${name}" is this builder's already, give each extension its own name`,
    );
  }
  own.set(name, extension);
  named.set(builder, own);
};

/** What each call does, by its method. */
export const supportCalls: Readonly<Record<string, DefineCall>> = {
  Given: step,
  When: step,
  Then: step,
  defineStep: step,
  Before: scenarioHook("Before"),
  After: scenarioHook("After"),
  BeforeStep: stepHook("BeforeStep"),
  AfterStep: stepHook("AfterStep"),
  BeforeAll: runHook("BeforeAll"),
  AfterAll: runHook("AfterAll"),
  defineParameterType: parameterType,
  makeWorld: worldMaker,
  setWorldConstructor: worldMaker,
  makeContext: contextMaker,
  setDefaultTimeout: setting("timeouts"),
  setParallelCanAssign: setting("parallelCanAssign"),
  // Read before the calls (`./supportCode.ts`): it wraps the definitions before it too.
  setDefinitionFunctionWrapper: () => undefined,
  extend,
};
