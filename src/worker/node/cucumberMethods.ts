// Cucumber's own support code (`cucumberCompatibility("@cucumber/cucumber")`, node mode), recorded by
// the plugin's own methods: what cucumber's exports become (the user's call 2026-12-11, replacing the
// stand-in in `require.cache`: `tmp/compat-assign/`, all four pools). The alias module main serves
// for `@cucumber/cucumber` re-exports cucumber's CommonJS exports but these
// (`../../core/plugin/compatibility.ts`), and the plugin's setup file writes these on cucumber's
// exports object itself (`./compatibilitySetup.ts`), so `require` and a package Node loads get them
// too. Each definition method is the plugin's recorder (`../support/recording.ts`, as
// `"@cucumber/cucumber"`, a step with cucumber's `DataTable`; the call's place the frame below it,
// the user's: its arguments as given, read and checked by the runtime as cucumber's builder reads
// and checks them, the runtime's messages; outside the support code's load the plugin's error);
// `world` and `context` the plugin's proxies of its scope (`./scope.ts`, as cucumber's `makeProxy`
// proxies its own: the running test case's World in a step, a hook or a transformer, a BeforeAll or
// AfterAll hook's context; outside them cucumber's own, its error). Node mode only.
import type { TableClass } from "@lotun/cucumber-runtime";
import { createRequire } from "node:module";
import { cucumberMethods } from "../../utils/cucumberMethods.ts";
import { record } from "../support/recording.ts";
import { nodeScope } from "./scope.ts";

const stepMethods = new Set<string>(["Given", "When", "Then", "defineStep"]);

/** What the plugin reads of cucumber's exports. */
interface CucumberExports {
  DataTable: TableClass;
  world: object;
  context: object;
}

const cucumber = createRequire(import.meta.url)(
  "@cucumber/cucumber",
) as CucumberExports;

/**
 * A proxy of `current()`, else `original` (cucumber's own proxy): every operation on it, as
 * cucumber's `makeProxy` does on its own.
 */
const proxyOf = (current: () => unknown, original: object) => {
  const thing = () => (current() as object | undefined) ?? original;
  return new Proxy(
    {},
    {
      defineProperty: (_, property, attributes) =>
        Reflect.defineProperty(thing(), property, attributes),
      deleteProperty: (_, property) =>
        Reflect.deleteProperty(thing(), property),
      get: (_, property) => Reflect.get(thing(), property, thing()) as unknown,
      getOwnPropertyDescriptor: (_, property) =>
        Reflect.getOwnPropertyDescriptor(thing(), property),
      getPrototypeOf: () => Reflect.getPrototypeOf(thing()),
      has: (_, property) => Reflect.has(thing(), property),
      isExtensible: () => Reflect.isExtensible(thing()),
      ownKeys: () => Reflect.ownKeys(thing()),
      preventExtensions: () => Reflect.preventExtensions(thing()),
      set: (_, property, value) =>
        Reflect.set(thing(), property, value, thing()),
      setPrototypeOf: (_, prototype) =>
        Reflect.setPrototypeOf(thing(), prototype),
    },
  );
};

const as = { convention: "@cucumber/cucumber" } as const;
const asStep = { ...as, DataTable: cucumber.DataTable };

/** Cucumber's definition methods, each the plugin's recorder. */
const recorders = Object.fromEntries(
  cucumberMethods.map((method) => {
    const recorder = (...args: unknown[]) => {
      record(method, args, recorder, stepMethods.has(method) ? asStep : as);
    };
    return [method, recorder];
  }),
) as Record<(typeof cucumberMethods)[number], (...args: unknown[]) => void>;

export const {
  Given,
  When,
  Then,
  defineStep,
  Before,
  After,
  BeforeStep,
  AfterStep,
  BeforeAll,
  AfterAll,
  defineParameterType,
  setDefaultTimeout,
  setDefinitionFunctionWrapper,
  setParallelCanAssign,
  setWorldConstructor,
} = recorders;

export const world = proxyOf(nodeScope.world, cucumber.world);
export const context = proxyOf(nodeScope.context, cucumber.context);
