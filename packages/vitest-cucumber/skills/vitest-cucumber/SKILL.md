---
name: vitest-cucumber
description: Run Cucumber feature files as Vitest tests or Storybook stories, with @lotun/vitest-cucumber and @lotun/storybook-cucumber. Use when setting either up, moving a cucumber-js project to Vitest, or writing or fixing feature files, step definitions, hooks, a World or extensions in a project that has one of them.
---

# vitest-cucumber

Read the page for your task before you write code, and follow it instead of your memory: the API
isn't `@cucumber/cucumber`'s, and it changes between versions.

Every page is Markdown under `https://lotun-io.github.io/vitest-cucumber/markdown/docs/`. The paths
below start there. A link on a page, such as `/guides/running`, is `guides/running.md` there. A
folder's is its `index.md`: `/modes/node` is `modes/node/index.md`.

First see what the project has: its Vitest config, `.storybook/`, and its support code, usually in
`features/support/`. Keep to its mode and its style.

## Set up

| Task                                                            | Page                                            |
| --------------------------------------------------------------- | ----------------------------------------------- |
| the first feature, start to end                                 | `getting-started.md`                            |
| steps that run in Node                                          | `modes/node/index.md`                           |
| steps that run in a real browser                                | `modes/browser/index.md`                        |
| scenarios as Storybook stories                                  | `modes/storybook/index.md`                      |
| several projects, or a monorepo                                 | `guides/projects.md`                            |
| the plugin's options, and Vitest's for each Cucumber CLI option | `packages/vitest/options.md`                    |
| the Storybook addon's options                                   | `packages/storybook/configuration.md`           |
| step definitions written for `@cucumber/cucumber`               | `guides/support-code/cucumber-compatibility.md` |

## Write

| Task                                                        | Page                                                                                   |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| a feature and its steps, in the project's mode              | `modes/node/features.md`, `modes/browser/features.md` or `modes/storybook/features.md` |
| extensions: steps with the state they share                 | `guides/support-code/extensions.md`                                                    |
| step definitions, doc strings, data tables, parameter types | `guides/support-code/steps.md`                                                         |
| the World, `defineSupport()`                                | `guides/support-code/world-and-context.md`                                             |
| hooks                                                       | `guides/support-code/hooks.md`                                                         |
| timeouts                                                    | `guides/support-code/timeouts.md`                                                      |
| tags and Markdown feature files                             | `guides/feature-files.md`                                                              |
| the Storybook steps, and a scenario's story                 | `guides/storybook/stories-and-steps.md`                                                |
| Storybook's tags                                            | `guides/storybook/tags.md`                                                             |
| every function and type                                     | `packages/vitest/api.md`, `packages/storybook/api.md`                                  |

## Run and fix

| Task                                                     | Page                        |
| -------------------------------------------------------- | --------------------------- |
| run one scenario or a tag, retries, watch mode, coverage | `guides/running.md`         |
| what a failed, undefined or pending step looks like      | `guides/results.md`         |
| an error message                                         | `guides/troubleshooting.md` |
| something that doesn't work                              | `guides/limitations.md`     |

Run the feature after you change it: `npx vitest run features/cart.feature`.
