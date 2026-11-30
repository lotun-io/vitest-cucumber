# @lotun/vitest-cucumber

## 1.0.0-beta.12

### Patch Changes

- Storybook: in `storybook dev`, a save has Storybook re-index only the features whose index entries it changed. A feature added to a stories file no longer re-indexes the other features on it unless their entries change (one of them now has its label, for example). Those needless re-indexes could land while Storybook 10 was building its index, and Storybook's index lost them. Storybook's index generator is no longer wrapped: 1.0.0-beta.11's wait for its builds is gone.

## 1.0.0-beta.11

### Patch Changes

- Storybook: in `storybook dev`, a feature's stories no longer vanish from the sidebar (an open one showing "Couldn't find story matching id … after HMR", until another file was saved) when a feature file or stories file is saved. The plugin re-indexes the features a save leaves out of date, and Storybook 10's index lost those invalidated while it was building an index; the plugin now waits for that build first. Fixed in Storybook 11 itself.
- A test's tags are its scenario's in order, as Storybook combines a story's, in every mode: a later `@tag(!smoke)` takes `smoke` off, a later `@tag(smoke)` puts it back, and `!smoke` is never a tag of its own. In a Storybook project a story test also has its stories file's tags (the meta's, the story's own) and the preview's, without Storybook's built-in ones. Before, a tag taken off anywhere was off the test even when put back, and node and browser mode kept `!smoke` as a tag.

## 1.0.0-beta.10

### Patch Changes

- ea02493: Storybook: a docs page attached to a feature file that can't be used (`<Meta of={…}>` on a feature that doesn't parse or whose stories can't be linked) no longer stops every story test at startup with Storybook's "Could not find or load CSF file". The feature's own story tests fail with its error, and the others run.
- a4199e0: A setup file's fake timers (`vi.useFakeTimers()` in `setupFiles`) no longer stop a step's or hook's timeout, which made the run hang, nor change a result's duration or a message's timestamp: the plugin's own setup file, first in every project's `setupFiles`, saves the real timers and clock before the project's setup files run.
- 4bd54a1: An `After` or `AfterStep` hook's `result` is a copy of its own: writing to it no longer changes a scenario's outcome (Cucumber hands over the recorded result, and its maintainers don't support changing it: cucumber-js#1724). An `After` hook that marked a passing scenario `FAILED` used to fail it with the plugin's internal error; now nothing changes. Share what a later hook needs through the World.
- ef27eef: Error messages about your files have one shape: what's wrong, then each place it's about on a line of its own, from the project's root, like a stack trace. A feature file that can't be parsed lists each parse error with its `path:line:column`, a Storybook feature that can't be linked lists each problem with its places (a step matching two Storybook steps names both definitions and the step), and no message has an absolute path any more. A Storybook step whose expression cucumber refuses says so with cucumber's reason and its place, and a Storybook feature without scenarios says it has none (it was told it names no stories file).
- 4bd54a1: Storybook: cucumber's worker variables (`CUCUMBER_WORKER_ID`, `CUCUMBER_TOTAL_WORKERS`, `CUCUMBER_PARALLEL`) are set in Storybook's own preview too (`storybook dev`, a static build), on `import.meta.env`, as one worker of one. They were undefined there; story tests already had them.
- 706b3db: Storybook: `storybook build` no longer breaks a JavaScript step or hook with a comment holding `=>` between its parameters and its arrow (`(world /* => */) => …`). The statement the build writes into a World-taking arrow function went inside the comment, and the module no longer parsed.
- ea02493: Storybook: a feature names its stories file in its Background (`Given the stories of "./Button.stories.ts"`), and every scenario names its story (`Given the "Primary" story`, `"default"` for the meta). The stories file next to a feature is no longer taken, and a scenario without a story step no longer runs on the meta: a feature or scenario without them fails with an error saying what to add. The Storybook steps' placeholders now match as cucumber's `{string}`: write their values in quotes. The plugin no longer defines parameter types, which made a regular expression step with a `(\w+)` group fail in Storybook (ambiguous parameter types)
- 706b3db: Storybook: a feature's link error that a Background's step gives every scenario (a story its stories file doesn't have, say) is listed once, not once per scenario.
- 473c1b3: Storybook: a story re-rendered while it plays (a file saved in `storybook dev`) no longer breaks its new play. Storybook starts the new play without reloading the page, and the old one's end cleared the running story: `story()` threw "no story is running" and the new play's steps left the Interactions panel. A page now plays one story at a time, the new play starting once the old one ends.
- 706b3db: Storybook: a Storybook step definition in a comment (`// Given("the {storybook:story} story", …)`, an old copy) is no longer read as a step. It made every story step "match 2 Storybook steps".
- 706b3db: Storybook: a Storybook step defined with TypeScript's type arguments (`Given<StoryWorld>("the {storybook:story} story", …)`) is found. It wasn't, and every scenario then failed with "names no story".
- ea02493: A Gherkin tag written `@tag(<name>)` is the tag `<name>`, in every mode: Vitest's tag filters and definitions name it (`--tags-filter slow`, `{ name: "slow", timeout: 30_000 }`), and so does a cucumber hook (`Before({ tags: "slow" })`). Storybook's own tags are written so: `@tag(!dev)`, `@tag(!test)`, `@tag(dev)`, `@tag(test)`, replacing `@!dev`, `@!test`, `@dev` and `@test`, which are now plain tags. In a Storybook project, Storybook's built-in tags (`dev`, `test`, `autodocs`, …) aren't the story tests' Vitest tags, nor declared on the project. A scenario's test also leaves out a tag the scenario takes off (`@tag(!smoke)`): neither `smoke` nor `!smoke`, as its story isn't `smoke`.

## 1.0.0-beta.9

### Patch Changes

- `BeforeStep` and `AfterStep` with `{ tags: null }` or `{ tags: "" }` run for every step, as cucumber's: the support code failed to load
- Storybook's static build no longer fails on a script with an arrow function's directive written without its `;` (`'use strict'` then a line break), on a very deeply nested module, or on a module its parser refuses: each is built as it is
- Storybook's static build no longer contains the absolute path of the folder it was built in (it had the project's, e.g. `/home/<user>/…`, which a published Storybook showed)
- Storybook: a stories file outside Storybook's folder (`../shared/Card.stories.tsx`, in a monorepo) has its features in `featuresOf`, and one in a folder named with a dot (`.design/`) loads its feature files' stories: the plugin wrote their paths otherwise than Storybook does
- Storybook: two scenarios of a feature that would get one story id (the same name, names differing only in case or punctuation, an Outline's rows its name doesn't tell apart, two features on one stories file whose names differ only so) now fail the feature with an error naming each and the id, where the second was numbered or Storybook silently kept one. A story's id now has its Rule's name before its own, so one name in two Rules is two stories. A scenario named with characters a JavaScript name can't have (`²`, `①`) no longer breaks its feature's module.
- A step defined with a parameter type name no type may have (`{order.id}`) gets cucumber's summary, the type listed as missing: the summary failed with the plugin's own error
- Windows: an `import` glob with `\` (one made with `path.join`, `path.resolve` or `fileURLToPath` in the config) loads its support code, as cucumber reads it there. It matched nothing, so every step was undefined

## 1.0.0-beta.8

### Patch Changes

- Steps from an npm package work in browser mode, Storybook's story tests and `storybook dev`: a support file imports the package, nothing else names it. Vite pre-bundled such a package together with Cucumber's own Node code, so the page failed as the support code loaded ("Cannot destructure property 'TERM' of 'env'"); node mode already worked
- Storybook: in a static build (`storybook build`), an arrow function's `world` argument is recognised again (a test run hook's `context` too). The build minifies the support code and renames the parameter, so every such step or hook was called as Cucumber's own ("function uses multiple asynchronous interfaces", `world.story` undefined); story tests and `storybook dev` were not affected
- A package a support file imports is pre-bundled as Vitest or Storybook starts, in browser mode, Storybook's story tests and `storybook dev`. Vite's scanner could not see the support files behind the feature files, so such a package was found only as the page first imported it: Vite pre-bundled it then and reloaded the page in the middle of the run ("Vite unexpectedly reloaded a test"; a story test could fail with "Failed to fetch dynamically imported module"), on every first run, CI's among them

## 1.0.0-beta.7

### Patch Changes

- a60d74f: Storybook: a scenario can say where its story is, with Storybook's own tags written as Gherkin tags. `@!test` keeps it in Storybook's sidebar and out of story tests (a skipped test in Vitest); `@!dev` runs it as a story test and keeps it out of the sidebar; `@dev` and `@test` put back what a feature's tag, the story or the stories file's meta took away. In a Storybook project these four are the story's Storybook tags (without the `@`) and no longer its test's Vitest tags

## 1.0.0-beta.6

### Patch Changes

- d623653: An undefined step's snippet is an arrow function (`When('I pay', () => { … })`), as the docs now write steps and hooks; Cucumber's `function` form still works
- 89bfa2d: Node mode loads Cucumber's own code only when your support code reads one of the exports only it has (a formatter class, `supportCodeLibraryBuilder`, …): about 40 ms and 23 MB less per worker, which with Vitest's default `isolate` is per feature file.
- 9c507ef: An arrow function's `world` argument is recognised after a comment (`(/** @type {Cart} */ world, item) => …`, or a comment line above it in a function written over several lines): in a plain JavaScript support file such a function was called as Cucumber's own, its `world` the step's first argument

## 1.0.0-beta.5

### Patch Changes

- 0dc176f: Browser mode and Storybook projects run with Vitest's `fsModuleCache` off: Vitest kept a feature's generated module there, so `vitest list` and `--changed` could read an outdated one
- a9c5507: A step whose parameter type's transformer throws `null` or `undefined` fails, instead of passing without running
- b06fdb2: The `import` option is required: `cucumber()` without it fails with what to give, e.g. `import: ["features/**/*.ts"]`
- 0dc176f: `vitest list` lists every scenario and example row at its Gherkin line, in node mode, browser mode and Storybook, and Vitest's filters apply to it (`file:line`, tags). A failure's header names the scenario's line in every run
- d55740f: `@vitest/utils` is installed with the plugin: no peer dependency to add
- bf3fbcd: An arrow function can take the World as an argument: a step or hook whose first parameter is named `world` gets the World there, before Cucumber's own arguments (`Given("a cart with {string}", (world: CartWorld, item: string) => …)`, `Before((world: CartWorld, { pickle }) => …)`); a `BeforeAll` or `AfterAll` hook whose first parameter is named `context` gets its context. The plugin's types type Cucumber's hooks for it (`"types": ["@lotun/vitest-cucumber"]` in a `tsconfig.json` that doesn't check the Vitest config). An arrow step whose first parameter was already named `world` for something else needs another name

## 1.0.0-beta.4

### Patch Changes

- Storybook gets the plugin and its options from its addon entry in `.storybook/main.ts`, and Storybook's sidebar follows Vitest's tree

  - Storybook: the addon entry in `.storybook/main.ts` is `cucumber({ … })` from `@lotun/vitest-cucumber/storybook/node`, with the options (`addons: ["@storybook/addon-vitest", cucumber({ import: ["features/**/*.ts"] })]`). Storybook and its story tests use those options, and the addon gives the story tests their plugins: remove `cucumber()` from the Storybook project's Vitest config.
  - A `cucumber()` in a Storybook project's Vitest config, its own or one it inherits from the config that declares it (unless the project sets `extends: false`), fails the run, and the message says what to do.
  - A wrong option fails as `cucumber()` is called, not as a run starts.
  - Storybook's sidebar shows a feature as Vitest's tree: the feature a folder, each Rule a folder (its name, without "Rule:"), each Scenario Outline a component with its examples as stories, scenarios directly under their feature or Rule. A stories file's own `id` keeps the stories' ids.
  - Empty names: a feature without a name is `Feature: <its file name>` in Storybook (no suite in Vitest), a Rule or Scenario Outline without one shows its keyword as written, an example without one the language's `Example` keyword.
  - Two feature files on one stories file with the same name fail (they'd share their stories' ids), naming the other file.
  - A docs page attached to a feature (`<Meta of={…} />` with the feature file's module) is listed in its feature's folder.

## 1.0.0-beta.3

### Patch Changes

- A faster start, and the plugin's own option errors

  - Vitest's main process, and Storybook's, start about 125 ms sooner and use about 44 MB less memory: the options no longer go through Cucumber's configuration loader.
  - An `import` that isn't an array of strings, or a `language` Gherkin doesn't have, fails with the plugin's own message.

## 1.0.0-beta.2

### Patch Changes

- Storybook: a feature is listed under its stories file's title also when the stories file writes none (Storybook's automatic title)

  - Fixes "Duplicate stories with id" for a scenario named like one of its stories file's stories.
  - A feature in another folder is listed under its stories file, not under its own path.
  - Story tests show their status in Storybook's UI for these features too.
  - A stories file with no written `title` that no `stories` pattern matches is the feature's link error.

## 1.0.0-beta.1

### Patch Changes

- Storybook: scenario stories are tagged `!manifest`

## 1.0.0-beta.0

### Major Changes

- 1.0: a rewrite. Feature files run as Vitest tests in Node, in a real browser, or as Storybook stories, with one plugin and the same `@cucumber/cucumber` support code. Documentation: https://lotun-io.github.io/vitest-cucumber/

  **Breaking changes**

  - **Requirements**: Node.js 24 or later, Vitest 5, `@cucumber/cucumber` 13.
  - **Options**: `cucumber()` takes `import`, `strict`, `dryRun`, `backtrace`, `language` and `worldParameters`. Every other Cucumber option is ignored, and Cucumber's configuration files and profiles aren't read.
  - **`CUCUMBER_OPTIONS` is no longer read.** Use Vitest's own: `--tagsFilter "@smoke"` for tags, `-t` for names, `test.retry` for retries, `--bail` for fail-fast.
  - **Vitest reports the run.** Cucumber's formatters, plugins and publishing aren't supported.
  - **`setDefaultTimeout` throws**: a step or hook without its own `timeout` has Vitest's `testTimeout` (`hookTimeout` for `BeforeAll` and `AfterAll`). `setParallelCanAssign` throws too (it was a no-op), and `BeforeAll`/`AfterAll` with `on: "COORDINATOR"` aren't supported: use Vitest's `globalSetup`.
  - **`@lotun/vitest-cucumber/browser` is removed** (its `runCucumber`). Browser mode needs only `test.browser`; Storybook has its own preset, below.
  - **`CUCUMBER_WORKER_ID`** is Vitest's pool id, a slot from 1 to `maxWorkers` (it was `VITEST_WORKER_ID`).

  **What 1.0 does**

  - **Every scenario, and every row of a Scenario Outline, is a Vitest test**, in a suite per Feature, Rule and Outline. Run one by its Gherkin line (`cart.feature:12`), by tag or by name.
  - **Gherkin tags are Vitest tags**: `--tagsFilter "@smoke && !@slow"`, and a tag declared in `test.tags` gives its scenarios `retry`, `timeout` or `skip`.
  - **Browser mode runs Cucumber's runtime in the page**: steps, hooks and the World in Chromium, Firefox or WebKit.
  - **Storybook**: with the `@lotun/vitest-cucumber/storybook` preset, a feature file listed in Storybook's `stories` is a stories file of its own, each scenario a story on the stories file next to it (`Login.feature` and `Login.stories.ts`). They play in Vitest with Storybook's Vitest addon, in Storybook's UI and its test widget, and in static builds. `story()` gives a step the running story; `featuresOf()` and `onFeaturesChange()` show a stories file's features on its docs page.
  - **Failures at the Gherkin line**: a failing step's error is your own, with a code frame in the feature file. An undefined, pending or ambiguous step fails its test with Cucumber's summary and snippets.
  - **Attachments** (`this.log`, `this.link`, `this.attach`) are the test's Vitest annotations.
  - **Watch mode** reruns what a saved feature file, step definition or imported module concerns, and every feature file when a support file is added or removed.
  - **Markdown feature files** (`.feature.md`).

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
