// Cucumber's `world` and `context` exports made the plugin's, once per worker: imported by the
// plugin's setup file with `compatibility` naming cucumber (`./setupFile.ts`, before the project's
// own setup files; a module, so cached: with `isolate: false` the setup file runs again before each
// test file, this module once). They read the plugin's scope (`./scope.ts`): the running test case's
// World in a step, a hook or a transformer (every definition's, whichever import defined it), a
// BeforeAll or AfterAll hook's context; outside them cucumber's own (its error: "Attempted to access
// `world` from incorrect scope"). Cucumber's entry's exports, its public `require` entry's: each a
// configurable getter (13.3.0's `index.js`), redefined to give a proxy of the plugin's, as
// cucumber's own (its `makeProxy`, `lib/runtime/scope/make_proxy.ts`) gives its scope's. Its ES
// module entry (`wrapper.mjs`) copies them as it first evaluates (`export const world =
// cucumber.world`): before this module ran (a setup file put first, a preload), it copied cucumber's
// own, and its `world` would never be the plugin's, so the plugin's error instead. A setup file runs
// in the test file's own context, a vm pool's too (a preload, `--import`, never reaches a vm pool's
// copy of cucumber: checked 2026-12-04, `tmp/scope-preload/`). Node mode only.
import { createRequire } from "node:module";
import { pluginError } from "../../utils/errors.ts";
import { nodeScope } from "./scope.ts";

/** Cucumber's scope exports. */
type ScopeExports = Record<"world" | "context", object>;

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

const cucumber = createRequire(import.meta.url)(
  "@cucumber/cucumber",
) as ScopeExports;
const replaced: ScopeExports = {
  world: proxyOf(nodeScope.world, cucumber.world),
  context: proxyOf(nodeScope.context, cucumber.context),
};
for (const name of ["world", "context"] as const) {
  Object.defineProperty(cucumber, name, {
    enumerable: true,
    configurable: true,
    get: () => replaced[name],
  });
}

const imported =
  (await import("@cucumber/cucumber")) as unknown as ScopeExports;
if (imported.world !== replaced.world) {
  throw pluginError(
    "@cucumber/cucumber imported before the plugin's setup file: its `world` and `context` can't be the running ones",
  );
}
