// What `cucumberCompatibility("@cucumber/cucumber")` makes the plugin's in cucumber's exports: its
// definition methods (13.3.0's `lib/index.ts`, its builder's `methods`) and `world` and `context`.
// Main's alias module re-exports them from the worker's (`../core/plugin/compatibility.ts`,
// `../worker/node/cucumberMethods.ts`), the setup file writes them on cucumber's CommonJS exports
// (`../worker/node/compatibilitySetup.ts`). Anywhere.

/** Cucumber's definition methods. */
export const cucumberMethods = [
  "Given",
  "When",
  "Then",
  "defineStep",
  "Before",
  "After",
  "BeforeStep",
  "AfterStep",
  "BeforeAll",
  "AfterAll",
  "defineParameterType",
  "setDefaultTimeout",
  "setDefinitionFunctionWrapper",
  "setParallelCanAssign",
  "setWorldConstructor",
] as const;

/** Cucumber's proxies of the running scope. */
export const cucumberScopes = ["world", "context"] as const;
