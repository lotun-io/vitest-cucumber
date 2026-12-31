# @lotun/vitest-cucumber

## 1.0.0-beta.19

### Patch Changes

- f09e37a: `cucumber()` gives one Vite plugin, not a list with one in it.
- f09e37a: A node project with `extends: true` no longer shows the plugin's own lines in its errors.
- 2d5fef9: An error whose own `toJSON` throws no longer hides the scenario's other errors: it's shown as `thrown value can't be shown`, at its line.
- f9b1346: A shared folder with a copy of the plugin or the addon of its own (a monorepo's package) works in browser mode and in Storybook too: a page uses the project's copy.
  Story tests with `vitest --watch`: saving a component or a stories file runs the scenarios on its stories again.
  Scenarios of very large feature files (a thousand and more) run faster.
- b5b9dad: A wrong argument that TypeScript already refuses (in `defineSupport()`, `createExtension()` and `cucumberCompatibility()`) has no error message of its own any more.
- 2d5fef9: Error messages are a little shorter: they no longer start with "the".
- aa1f5f0: `vitest list` fails with a feature file that can't be parsed and names it. It was left out without a word.
- ae59a12: With `cucumber()` and browser mode in an app's own `vite.config.ts`, `vite dev` no longer reloads the app when it first loads a package.
- f9b1346: A project can have its own `cucumber()` next to one it inherits with `extends: true`: its own is used.
  The runtime: a step cancelled before it starts gets the host's error and says which step it was, and one error that ends two parameter types is reported once.
  The runtime's exported types no longer depend on `@cucumber/core`, so a host that writes type declarations compiles.
- Updated dependencies [2d5fef9]
- Updated dependencies [f9b1346]
  - @lotun/cucumber-runtime@0.1.0-beta.6

## 1.0.0-beta.18

### Patch Changes

- ae1f530: Steps and hooks get `scenario` and `step`: a doc string is `step.docString`, a table `step.dataTable`, a hook's pickle `scenario.pickle`. A hook's `result` has every error in `errors` (https://lotun-io.github.io/vitest-cucumber/packages/vitest/api#scenario).
  Skip with `scenario.skip()`, leave pending with `scenario.pending()`, each with a reason if you like: a returned `"skipped"` or `"pending"` means nothing now, the step passes (https://lotun-io.github.io/vitest-cucumber/guides/support-code/steps#skip-or-leave-pending).
  `@tag(!@smoke)` stays whole in `scenario.gherkinDocument`. In node mode, steps of a shared folder with its own copy of the plugin work, and two different versions are an error that says so. In browser mode and Storybook, projects installed with npm or Bun next to `@cucumber/cucumber` run. In Safari, an error from a monorepo's package is at its source. Watch mode reruns when you add or delete a support file outside the root.
- Updated dependencies [ae1f530]
  - @lotun/cucumber-runtime@0.1.0-beta.5

## 1.0.0-beta.17

### Patch Changes

- `defineSupport()` takes a builder function; step packages are `createExtension()`'s (https://lotun-io.github.io/vitest-cucumber/guides/support-code/extensions).
  Steps, hooks and transformers get one object first: `({ world, signal }, …)`. A cancelled scenario ends its running step, then runs its After hooks. Several errors are headed by their number: `Caused by: 2 errors:`.
  Steps and hooks take a `timeout`, milliseconds or a Vitest tag that has one; `.timeouts()` sets the defaults (https://lotun-io.github.io/vitest-cucumber/guides/support-code/timeouts). `import` takes `!` patterns. The package has a skill for coding agents: pnpm offers it after an install (https://lotun-io.github.io/vitest-cucumber/getting-started#with-a-coding-agent).
- Updated dependencies
  - @lotun/cucumber-runtime@0.1.0-beta.4

## 1.0.0-beta.16

### Patch Changes

- a66523e: Cucumber's message types that the hooks' parameters hold are re-exported, types only, by `@lotun/vitest-cucumber/@cucumber/messages`: a project emitting declarations needs no `@cucumber/messages` of its own.
  `Status` is cucumber's enum re-exported, not a copy of it.
- 488a796: A parameter type cucumber refuses is named by its name, `parameter type {price} can't be defined`, no longer `defineParameterType can't be defined`.
- a66523e: A project that emits declarations (`declaration`, `composite`) can export its support and the functions taken from it.
- a66523e: `defineSupport()` changed: how a project writes its World, context, parameter types and step packages (https://lotun-io.github.io/vitest-cucumber/guides/support-code/world-and-context).
- Updated dependencies [488a796]
  - @lotun/cucumber-runtime@0.1.0-beta.3

## 1.0.0-beta.15

### Patch Changes

- 0aec640: Steps and hooks take no options but a hook's `{ tags }`: timeouts are Vitest's, reported at the step or hook that was running.
  Each hook kind has its own parameter type (`BeforeParameter`, `AfterParameter`, `BeforeStepParameter`, `AfterStepParameter`); with `cucumberCompatibility()`, Cucumber's options are kept and its settings calls ignored with a warning.
  A feature file imported with a query (`?raw`, `?url`) is Vite's import of it, no longer its tests.
  With `isolate: false`, a support code error such as `defineSupport` called twice fails every feature file of the worker, not only the first.
- Updated dependencies [6570f22]
  - @lotun/cucumber-runtime@0.1.0-beta.2

## 1.0.0-beta.14

### Patch Changes

- A rewrite with an API of its own: support code is written with the plugin's functions, which run the same in node mode, browser mode and Storybook. Support code written for the earlier betas needs changing. Docs: https://lotun-io.github.io/vitest-cucumber/

  **Support code**, from `@lotun/vitest-cucumber`: `Given`, `When`, `Then`, `Before`, `After`, `BeforeStep`, `AfterStep`, `BeforeAll`, `AfterAll`, `defineSupport`, `DataTable`, `Status`.

  - The World is the first argument of every step, hook and parameter type transformer (no `this`); a step's last argument is `{ dataTable, docString }`, a doc string `{ content, mediaType }`. `BeforeAll` and `AfterAll` get the run's context.
  - `defineSupport({ context, world, parameterTypes })`, once per project: `context` makes the run's context from the `worldParameters` option (`ContextOptions` types them), `world` each scenario's World from that context; without them each is `undefined`. Registered, it types the package's own functions everywhere.
  - A hook's `tags` is a Vitest tag expression (`@smoke && !@slow`). Timeouts are Vitest's (`timeout: 0` is no limit), attachments Vitest's annotations: no `setWorldConstructor`, `setDefaultTimeout`, `attach`, `log` or `link`.
  - A package of steps is types alone: `Support<{ world; parameterTypes }>` and `ParameterTypes<World>`.

  **Code written for `@cucumber/cucumber`** runs in node mode with `cucumberCompatibility("@cucumber/cucumber")` from `@lotun/vitest-cucumber/config` next to `cucumber()`, keeping `this` and Cucumber's tag expressions.

  Storybook's addon and Cucumber's runtime are packages of their own, `@lotun/storybook-cucumber` and `@lotun/cucumber-runtime`, each with its changelog.

- Updated dependencies
  - @lotun/cucumber-runtime@0.1.0-beta.1

## 1.0.0-beta.13

### Patch Changes

- The rewrite, published by hand: its notes are 1.0.0-beta.14's.

## 1.0.0-beta.12

### Patch Changes

- Storybook: `storybook dev` re-indexes only the features a save changed.

## 1.0.0-beta.11

### Patch Changes

- Storybook: a feature's stories stay in the sidebar as files are saved; a test's tags follow Storybook's order.

## 1.0.0-beta.10

### Patch Changes

- Storybook: a feature names its stories file and each scenario its story; `@tag(<name>)` tags; clearer errors.

## 1.0.0-beta.9

### Patch Changes

- Fixes for Storybook builds and story ids, and `import` globs on Windows.

## 1.0.0-beta.8

### Patch Changes

- Steps from npm packages in browser mode and Storybook; support files' packages pre-bundled.

## 1.0.0-beta.7

### Patch Changes

- Storybook: Storybook's own tags written as Gherkin tags.

## 1.0.0-beta.6

### Patch Changes

- Arrow function snippets; Cucumber's own code loaded only when needed.

## 1.0.0-beta.5

### Patch Changes

- `vitest list` lists scenarios; `import` is required; the World as an arrow function's argument.

## 1.0.0-beta.4

### Patch Changes

- Storybook: the options from its addon entry; the sidebar follows Vitest's tree.

## 1.0.0-beta.3

### Patch Changes

- A faster start; the plugin's own option errors.

## 1.0.0-beta.2

### Patch Changes

- Storybook: features listed under their stories file's title.

## 1.0.0-beta.1

### Patch Changes

- Storybook: scenario stories tagged `!manifest`.

## 1.0.0-beta.0

### Major Changes

- 1.0: feature files as Vitest tests in Node, a browser or Storybook, with one plugin.

## 0.5.4

### Patch Changes

- 19d960b: Add support for vitest 5

## 0.5.3

### Patch Changes

- 957e3e2: Update @cucumber deps

## 0.5.2

### Patch Changes

- 54be580: Use Cucumber's mergeConfigurations instead of overwriting plugin config with CUCUMBER_OPTIONS

## 0.5.1

### Patch Changes

- 8e12431: Fix importGlobs to load as virtual module

## 0.5.0

### Minor Changes

- 6424706: Export `runCucumber` from `@lotun/vitest-cucumber/browser` — runs a feature file on demand from browser-realm code (e.g. Storybook play functions)

## 0.4.4

### Patch Changes

- d7fcc9c: Replace glob with tinyglobby in node support loading
- d7fcc9c: Browser mode multi-project isolation

## 0.4.3

### Patch Changes

- 4346b26: Simplify browser node bridge
- 6746574: Replace Vitest private onCleanup with public alternative

## 0.4.2

### Patch Changes

- decef0a: Improve Cucumber config parsing - config files, named profiles
- 3b0d33d: Support for Cucumber publish option

## 0.4.1

### Patch Changes

- 2a5d460: Cucumber attachments now surface as Vitest test annotations

## 0.4.0

### Minor Changes

- 0fa659b: Add Vitest browser mode support — step and hook bodies now run in the browser, with @cucumber/cucumber importable there.

## 0.3.0

### Minor Changes

- 282c3ed: BeforeAll / AfterAll hooks now run once per worker instead of once per feature file

## 0.2.10

### Patch Changes

- a9c10ea: Prevent silent skip when a feature file errors with no runnable tests

## 0.2.9

### Patch Changes

- c29e383: Update cucumber dependencies

## 0.2.8

### Patch Changes

- 21d03f3: Skip test when all scenarios are filtered out

## 0.2.7

### Patch Changes

- 237dac0: Enhance status fallback

## 0.2.6

### Patch Changes

- d598613: Enhance error stack frames

## 0.2.5

### Patch Changes

- dee7ff3: Add support for @cucumber/cucumber v13.x

## 0.2.4

### Patch Changes

- 74bc9e2: remove @cucumber/gherkin from deps

## 0.2.3

### Patch Changes

- d97d372: Add support for running specific feature files and scenarios

## 0.2.2

### Patch Changes

- 5083ca0: Improve status handling

## 0.2.1

### Patch Changes

- 4683257: Scenarios with no steps are now skipped instead of hanging the test suite.

## 0.2.0

### Minor Changes

- 59f2ca1: Vitest test order now matches Cucumber's execution order

## 0.1.10

### Patch Changes

- a6f1ee7: Retry support - scenarios retried via Cucumber's retry option now correctly report the final attempt's result.

## 0.1.9

### Patch Changes

- 06409bd: Scenarios now run as concurrent Vitest tests, streaming results in real-time as each scenario completes.

## 0.1.8

### Patch Changes

- 26d8dff: Fix double diff output in createError

## 0.1.7

### Patch Changes

- 8af28aa: Enhance error handling

## 0.1.6

### Patch Changes

- c0fa71e: Enhance README with examples

## 0.1.5

### Patch Changes

- 2542b1f: Add readme to package.json files

## 0.1.4

### Patch Changes

- 1d624e2: Add example folder

## 0.1.3

### Patch Changes

- f04ebba: Update package exports

## 0.1.2

### Patch Changes

- 0990f52: Update readme

## 0.1.1

### Patch Changes

- 27ebc2e: Initial release
