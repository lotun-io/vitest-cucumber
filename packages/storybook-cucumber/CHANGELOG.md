# @lotun/storybook-cucumber

## 1.0.0-beta.19

### Patch Changes

- b011cce: `storybook dev`: saving a file takes less work while no page has shown `<Features />`.
- 867990e: `storybook build` works with a `cucumber()` in the project's `vite.config.ts`, and Vitest warns that the addon doesn't use it.
- f9b1346: A shared folder with a copy of the plugin or the addon of its own (a monorepo's package) works in browser mode and in Storybook too: a page uses the project's copy.
  Story tests with `vitest --watch`: saving a component or a stories file runs the scenarios on its stories again.
  Scenarios of very large feature files (a thousand and more) run faster.
- 7021ac5: A feature's docs page colors a tag after an emoji, and a table cell with an escape, at the right characters.
- 2d5fef9: Error messages are a little shorter: they no longer start with "the".
- Updated dependencies [f09e37a]
- Updated dependencies [f09e37a]
- Updated dependencies [2d5fef9]
- Updated dependencies [f9b1346]
- Updated dependencies [b5b9dad]
- Updated dependencies [2d5fef9]
- Updated dependencies [aa1f5f0]
- Updated dependencies [ae59a12]
- Updated dependencies [f9b1346]
  - @lotun/vitest-cucumber@1.0.0-beta.19

## 1.0.0-beta.18

### Patch Changes

- ae1f530: In `storybook dev`, scenarios go on working after you save a file the preview imports: the context `AfterAll` closed is made again, and `AfterAll` waits for a running scenario's `After` hooks.
  A scenario without steps is a story too, if its Background names one. In story tests, a cancelled scenario no longer shows the error of a loader the cancel stopped.
  In `storybook dev`, saving a support file no longer leaves every step undefined, and on Vite 6 an open page gets a support file you add. It follows `stories` and `import` outside its own folder, and starts from Vitest too (`storybookScript`). Stories open again after the debugger was paused at a skipped scenario.
- Updated dependencies [ae1f530]
  - @lotun/vitest-cucumber@1.0.0-beta.18

## 1.0.0-beta.17

### Patch Changes

- `storybookExtension` is now `storybook`, added by `.extend({ storybook })`; `getCurrentStory()` is removed.
  A feature's stories file must be one Storybook lists; its stories go under that file's full title. Some story ids change (names with digits or single letters).
  Storybook's UI has the timeouts of your Vitest project (https://lotun-io.github.io/vitest-cucumber/packages/storybook/configuration#timeouts-in-storybooks-ui). In story tests, a story's loaders, `beforeEach`, render and `afterEach` have a limit each. `<Features>` takes a function as its children. A scenario run from Storybook's sidebar starts faster in a project with many features. A stories, support or feature file that can't be read fails with the whole reason as the error's cause.
- Updated dependencies
  - @lotun/vitest-cucumber@1.0.0-beta.17

## 1.0.0-beta.16

### Patch Changes

- The Storybook steps' placeholders are `storybookExtension`'s, each a `string`: Storybook's hosts no longer define them.
- Updated dependencies [a66523e]
- Updated dependencies [488a796]
- Updated dependencies [a66523e]
- Updated dependencies [a66523e]
  - @lotun/vitest-cucumber@1.0.0-beta.16

## 1.0.0-beta.15

### Patch Changes

- 9474707: In story tests, the story's `abortSignal` aborts when Vitest cancels the scenario's test, and a timeout is reported at the step or hook that was running.
  A scenario names a story of its stories file (no `"default"`); with CSF factories, `definePreview({ addons: [cucumber()] })` from the new `/preview` entry runs BeforeAll before the first story renders.
  In `storybook dev`, a saved feature plays its open story once, with its new steps, and a `.feature` outside `stories` is no longer linked to its stories file.
  Stories files are read by Storybook's own indexers: Svelte CSF (`.stories.svelte`) works.
- Updated dependencies [0aec640]
  - @lotun/vitest-cucumber@1.0.0-beta.15

## 1.0.0-beta.14

### Patch Changes

- Storybook's addon, a package of its own (it was `@lotun/vitest-cucumber/storybook`): `cucumber(options)` from `@lotun/storybook-cucumber/config` in `.storybook/main.ts`'s `addons` (its `import` globs written from `.storybook/`, as `stories` are), `getCurrentStory()` for the running story (`undefined` outside one), and `<Features />` from `@lotun/storybook-cucumber/blocks` for a docs page's features. Its support code is `@lotun/vitest-cucumber`'s, the same version. Docs: https://lotun-io.github.io/vitest-cucumber/packages/storybook
- Updated dependencies
  - @lotun/vitest-cucumber@1.0.0-beta.14

## 1.0.0-beta.13

### Patch Changes

- The rewrite, published by hand: its notes are 1.0.0-beta.14's.
