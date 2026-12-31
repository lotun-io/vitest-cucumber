# @lotun/cucumber-runtime

## 0.1.0-beta.6

### Patch Changes

- 2d5fef9: Error messages are a little shorter: they no longer start with "the".
- f9b1346: A project can have its own `cucumber()` next to one it inherits with `extends: true`: its own is used.
  The runtime: a step cancelled before it starts gets the host's error and says which step it was, and one error that ends two parameter types is reported once.
  The runtime's exported types no longer depend on `@cucumber/core`, so a host that writes type declarations compiles.

## 0.1.0-beta.5

### Patch Changes

- ae1f530: Steps and hooks of the plugin's convention get `scenario` and `step`, and a `result` with every error. What stops one first decides: a skip, pending or a cancel.
  A run ends with `afterAll()`, the next one has new contexts. `runScenario()` and `runHostCode()` take one object, `filter` picks the run's hooks, `beforeDefinitionStart` replaces `beforeDefinition`, `beforeFailure` and `transformError` replace `beforeError` (https://lotun-io.github.io/vitest-cucumber/packages/runtime/api).
  Limits count the user's code alone, and `attach()` takes bytes of another realm. A package can export its runtime under pnpm: `Runtime` is an interface. The pickle and the document it's given are frozen.

## 0.1.0-beta.4

### Patch Changes

- `createPreset(name)` gives a convention and its settings; `createRuntime` takes them as given.
  Extensions have their own World and context; each function has its own limit and `signal`, the host's own code too (`runHostCode()`).
  One `around` per run, one `RuntimeError` told apart by `kind`; `beforeDefinition` and `beforeError` replace `currentDefinition()`. A timeout of `0` is no limit, an option of `undefined` its default. After hooks always get `result`.

## 0.1.0-beta.3

### Patch Changes

- 488a796: A parameter type cucumber refuses is named by its name, `parameter type {price} can't be defined`, no longer `defineParameterType can't be defined`.

## 0.1.0-beta.2

### Patch Changes

- 6570f22: `conventionOverrides` changes the runtime's two conventions (each reader given `parse`), `conventions` adds a host's own, each complete.
  `"@lotun/vitest-cucumber"` reads a call strictly: a step `(pattern, code)`, a hook `(code)` or `({ tags }, code)`, a run hook `(code)`.
  New: `runtime.currentDefinition()`; `RunHook` renamed `RunHookInfo`; exported `ConventionOverridesByName`, `ConventionSettings`, `ParseOverrides`.

## 0.1.0-beta.1

### Patch Changes

- Cucumber's runtime, ported to run in any JavaScript environment: Vitest's workers, browser pages, Storybook's preview. `@lotun/vitest-cucumber` depends on its exact version. In development (0.x): its API can change in any release. Docs: https://lotun-io.github.io/vitest-cucumber/packages/runtime
