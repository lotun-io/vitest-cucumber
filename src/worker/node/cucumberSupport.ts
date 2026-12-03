// Cucumber's own support code (`compatibility: ["@cucumber/cucumber"]`), recorded as cucumber's
// methods make it: while the support files load, cucumber's builder holds the plugin's state, then
// its own again (cucumber outside the load: its own "isn't running", as before). The plugin's state:
// `reset()`'s fresh fields, thrown away after; its definition arrays' `push` and its parameter type
// registry's `defineSourcedParameterType` each cucumber's own, then recording what cucumber accepted;
// the setters' fields (`World`, the wrapper, the default timeout, `parallelCanAssign`) accessors on
// the builder, recording each assignment, removed after. Each call recorded at that moment, in the
// one order the plugin's own calls are recorded in (`../support/recording.ts`, as `"@cucumber"`;
// its place the first frame outside cucumber's package). Cucumber's methods run as they are (its
// checks, its errors); the runtime refuses what the plugin doesn't support (`setDefaultTimeout`,
// `setParallelCanAssign`, a coordinator's hook) at the recorded call. Relies on cucumber's
// builder's fields (13.3.0, `lib/support_code_library_builder/index.js`;
// `__tests__/cucumberSupport.test.ts` pins them). Node mode only: browser mode can't run cucumber.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { slash } from "../../utils/slash.ts";
import { record } from "../support/recording.ts";

/** A step's or hook's config, as cucumber pushes it. */
interface Config {
  code: unknown;
  options: unknown;
  /** A step's: its method's (`"Unknown"`: `defineStep`). */
  keyword?: string;
  pattern?: unknown;
}

/** A parameter type, as cucumber's registry keeps it (`@cucumber/cucumber-expressions`'). */
interface ParameterType {
  name: string;
  regexpStrings: string[];
  transformFn: unknown;
  useForSnippets: boolean;
  preferForRegexpMatch: boolean;
}

/** Cucumber's registry of parameter types: how cucumber defines one. */
interface Registry {
  defineSourcedParameterType(
    type: ParameterType,
    source: unknown,
    order: number,
  ): void;
}

/** Cucumber's support code builder (`supportCodeLibraryBuilder`): what the plugin reads of it. */
type Builder = Record<string, unknown> & {
  reset(cwd: string, newId: () => string): void;
};

/** Every field `reset()` assigns, and `status`: cucumber's state, swapped. */
const fields = [
  "status",
  "cwd",
  "newId",
  "originalCoordinates",
  "afterTestCaseHookDefinitionConfigs",
  "afterTestRunHookDefinitionConfigs",
  "afterTestStepHookDefinitionConfigs",
  "beforeTestCaseHookDefinitionConfigs",
  "beforeTestRunHookDefinitionConfigs",
  "beforeTestStepHookDefinitionConfigs",
  "definitionFunctionWrapper",
  "definitionOrder",
  "defaultTimeout",
  "parameterTypeRegistry",
  "stepDefinitionConfigs",
  "parallelCanAssign",
  "World",
] as const;

/** Each hook array, by its method. */
const hooks = {
  beforeTestCaseHookDefinitionConfigs: "Before",
  afterTestCaseHookDefinitionConfigs: "After",
  beforeTestStepHookDefinitionConfigs: "BeforeStep",
  afterTestStepHookDefinitionConfigs: "AfterStep",
  beforeTestRunHookDefinitionConfigs: "BeforeAll",
  afterTestRunHookDefinitionConfigs: "AfterAll",
} as const;

/** Each setter's field, by its method. */
const setters = {
  World: "setWorldConstructor",
  definitionFunctionWrapper: "setDefinitionFunctionWrapper",
  defaultTimeout: "setDefaultTimeout",
  parallelCanAssign: "setParallelCanAssign",
} as const;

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
  const { supportCodeLibraryBuilder } = await import("@cucumber/cucumber");
  const builder = supportCodeLibraryBuilder as unknown as Builder;
  const recorded = {
    convention: "@cucumber",
    library: cucumberFolder(),
  } as const;
  const own = Object.fromEntries(
    fields.map((field) => [field, builder[field]]),
  );
  builder.reset(cwd, () => "");

  /** `array` (`reset()`'s) recording each config cucumber pushes (`method`'s, else its step keyword's). */
  const pushRecorded = (array: Config[], method?: string) => {
    array.push = function push(...configs) {
      const length = Array.prototype.push.apply(array, configs);
      for (const { keyword, pattern, options, code } of configs) {
        if (method) {
          record(method, [options, code], push, recorded);
        } else {
          const step = keyword === "Unknown" ? "defineStep" : String(keyword);
          record(step, [pattern, options, code], push, recorded);
        }
      }
      return length;
    };
  };
  pushRecorded(builder.stepDefinitionConfigs as Config[]);
  for (const [field, method] of Object.entries(hooks)) {
    pushRecorded(builder[field] as Config[], method);
  }

  // `reset()`'s registry: each parameter type recorded once cucumber has defined it.
  const registry = builder.parameterTypeRegistry as Registry;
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
      transformer: type.transformFn,
      useForSnippets: type.useForSnippets,
      preferForRegexpMatch: type.preferForRegexpMatch,
    };
    record("defineParameterType", [options], defineSourced, recorded);
  };

  // The setters' fields: each assignment recorded (cucumber's setters only assign).
  for (const [field, method] of Object.entries(setters)) {
    let value = builder[field];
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
