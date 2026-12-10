// Cucumber's own support code (`compatibility: ["@cucumber/cucumber"]`), recorded as cucumber's
// methods make it: while the support files load, cucumber's builder holds the plugin's state, then
// its own again (cucumber outside the load: its own "isn't running", as before). The plugin's state:
// `reset()`'s fresh fields, thrown away after; its definition arrays' `push` and its parameter type
// registry's `defineSourcedParameterType` each cucumber's own, then recording what cucumber accepted;
// the setters' fields (`World`, the wrapper, the default timeout, `parallelCanAssign`) accessors on
// the builder, recording each assignment, removed after. Each call recorded at that moment, in the
// one order the plugin's own calls are recorded in (`../support/recording.ts`, as `"@cucumber"`;
// its place the first frame outside cucumber's package; a step's data table class the same
// cucumber's `DataTable`, so its code's `instanceof` holds). Cucumber's methods run as they are (its
// checks, its errors); the runtime refuses what the plugin doesn't support (`setDefaultTimeout`,
// `setParallelCanAssign`, a coordinator's hook) at the recorded call. Relies on cucumber's
// builder's fields (13.3.0, `lib/support_code_library_builder/index.js`): typed by cucumber's public
// types (`supportCodeLibraryBuilder`'s), so a field renamed or removed, or a config's or the
// registry's shape changed, is a compile error; what a field holds, or a new field `reset()`
// assigns, `__tests__/cucumberSupport.test.ts` pins. Node mode only: browser mode can't run cucumber.
import type { supportCodeLibraryBuilder } from "@cucumber/cucumber";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { slash } from "../../utils/slash.ts";
import { record } from "../support/recording.ts";

/** Cucumber's support code builder (its public `supportCodeLibraryBuilder`). */
type Builder = typeof supportCodeLibraryBuilder;

/** A step's config, as cucumber pushes it (its public `defineStep`'s). */
type StepConfig = ReturnType<Parameters<Builder["defineStep"]>[1]>[number];

/** A hook's config, as cucumber pushes it (its public `define…Hook`s'). */
type HookConfig =
  | ReturnType<Parameters<Builder["defineTestCaseHook"]>[0]>[number]
  | ReturnType<Parameters<Builder["defineTestStepHook"]>[0]>[number]
  | ReturnType<Parameters<Builder["defineTestRunHook"]>[0]>[number];

/** Cucumber's registry of parameter types (its public `finalize()`'s library's). */
type Registry = ReturnType<Builder["finalize"]>["parameterTypeRegistry"];

/**
 * Cucumber's state, swapped: every field `reset()` assigns, and `status`. Private fields, read by
 * name (`builder["…"]`): a name cucumber's types no longer have is a compile error; their values
 * are untyped (`any`), each cast where it's used.
 */
const stateOf = (builder: Builder) => ({
  status: builder["status"],
  cwd: builder["cwd"],
  newId: builder["newId"],
  originalCoordinates: builder["originalCoordinates"],
  afterTestCaseHookDefinitionConfigs:
    builder["afterTestCaseHookDefinitionConfigs"],
  afterTestRunHookDefinitionConfigs:
    builder["afterTestRunHookDefinitionConfigs"],
  afterTestStepHookDefinitionConfigs:
    builder["afterTestStepHookDefinitionConfigs"],
  beforeTestCaseHookDefinitionConfigs:
    builder["beforeTestCaseHookDefinitionConfigs"],
  beforeTestRunHookDefinitionConfigs:
    builder["beforeTestRunHookDefinitionConfigs"],
  beforeTestStepHookDefinitionConfigs:
    builder["beforeTestStepHookDefinitionConfigs"],
  definitionFunctionWrapper: builder["definitionFunctionWrapper"],
  definitionOrder: builder["definitionOrder"],
  defaultTimeout: builder["defaultTimeout"],
  parameterTypeRegistry: builder["parameterTypeRegistry"],
  stepDefinitionConfigs: builder["stepDefinitionConfigs"],
  parallelCanAssign: builder["parallelCanAssign"],
  World: builder["World"],
});

/** One of cucumber's state's fields. */
type Field = keyof ReturnType<typeof stateOf>;

/** Each hook array, by its method. */
const hooks = {
  beforeTestCaseHookDefinitionConfigs: "Before",
  afterTestCaseHookDefinitionConfigs: "After",
  beforeTestStepHookDefinitionConfigs: "BeforeStep",
  afterTestStepHookDefinitionConfigs: "AfterStep",
  beforeTestRunHookDefinitionConfigs: "BeforeAll",
  afterTestRunHookDefinitionConfigs: "AfterAll",
} as const satisfies Partial<Record<Field, string>>;

/** Each setter's field, by its method. */
const setters = {
  World: "setWorldConstructor",
  definitionFunctionWrapper: "setDefinitionFunctionWrapper",
  defaultTimeout: "setDefaultTimeout",
  parallelCanAssign: "setParallelCanAssign",
} as const satisfies Partial<Record<Field, keyof Builder["methods"]>>;

/** The keys of `object`, typed as its own. */
const keysOf = <T extends object>(object: T) =>
  Object.keys(object) as (keyof T)[];

/** Cucumber's package folder, with `/` (its frames aren't a call's place). */
const cucumberFolder = () =>
  slash(
    path.dirname(
      fileURLToPath(import.meta.resolve("@cucumber/cucumber/package.json")),
    ),
  );

/**
 * Imports the support code (`importSupport`) with cucumber's calls recorded (a recording running:
 * `startRecording`), cucumber's builder its own again after.
 */
export const withCucumberSupport = async (
  cwd: string,
  importSupport: () => Promise<void>,
) => {
  const { supportCodeLibraryBuilder: builder, DataTable } =
    await import("@cucumber/cucumber");
  const recorded = {
    convention: "@cucumber",
    library: cucumberFolder(),
  } as const;
  const own = stateOf(builder);
  builder.reset(cwd, () => "");
  const state = stateOf(builder);

  /** `array` (`reset()`'s) recording each config cucumber pushes, by `recordOne`. */
  const pushRecorded = <C>(
    array: C[],
    // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
    recordOne: (config: C, below: Function) => void,
  ) => {
    array.push = function push(...configs) {
      const length = Array.prototype.push.apply(array, configs);
      for (const config of configs) {
        recordOne(config, push);
      }
      return length;
    };
  };
  pushRecorded(
    state.stepDefinitionConfigs as StepConfig[],
    ({ keyword, pattern, options, code }, below) => {
      const method = keyword === "Unknown" ? "defineStep" : keyword;
      record(method, [pattern, options, code], below, {
        ...recorded,
        DataTable,
      });
    },
  );
  for (const field of keysOf(hooks)) {
    pushRecorded(state[field] as HookConfig[], ({ options, code }, below) => {
      record(hooks[field], [options, code], below, recorded);
    });
  }

  // `reset()`'s registry: each parameter type recorded once cucumber has defined it.
  const registry = state.parameterTypeRegistry as Registry;
  const define = registry.defineSourcedParameterType.bind(registry);
  registry.defineSourcedParameterType = function defineSourced(
    type,
    source,
    order,
  ) {
    define(type, source, order);
    const options = {
      name: type.name,
      regexp: type.regexpStrings,
      transformer: type["transformFn"],
      useForSnippets: type.useForSnippets,
      preferForRegexpMatch: type.preferForRegexpMatch,
    };
    record("defineParameterType", [options], defineSourced, recorded);
  };

  // The setters' fields: each assignment recorded (cucumber's setters only assign).
  for (const field of keysOf(setters)) {
    const method = setters[field];
    let value: unknown = state[field];
    Object.defineProperty(builder, field, {
      configurable: true,
      enumerable: true,
      get: () => value,
      set: function set(next: unknown) {
        record(method, [next], set, recorded);
        value = next;
      },
    });
  }

  try {
    await importSupport();
  } finally {
    for (const field of Object.keys(setters)) {
      Reflect.deleteProperty(builder, field);
    }
    Object.assign(builder, own);
  }
};
