---
"@lotun/vitest-cucumber": patch
---

A rewrite with an API of its own: support code is written with the plugin's functions, which run the same in node mode, browser mode and Storybook. Support code written for the earlier betas needs changing. Docs: https://lotun-io.github.io/vitest-cucumber/

**Support code**, from `@lotun/vitest-cucumber`: `Given`, `When`, `Then`, `Before`, `After`, `BeforeStep`, `AfterStep`, `BeforeAll`, `AfterAll`, `defineSupport`, `DataTable`, `Status`.

- The World is the first argument of every step, hook and parameter type transformer (no `this`); a step's last argument is `{ dataTable, docString }`, a doc string `{ content, mediaType }`. `BeforeAll` and `AfterAll` get the run's context.
- `defineSupport({ context, world, parameterTypes })`, once per project: `context` makes the run's context from the `worldParameters` option (`ContextOptions` types them), `world` each scenario's World from that context; without them each is `undefined`. Registered, it types the package's own functions everywhere.
- A hook's `tags` is a Vitest tag expression (`@smoke && !@slow`). Timeouts are Vitest's (`timeout: 0` is no limit), attachments Vitest's annotations: no `setWorldConstructor`, `setDefaultTimeout`, `attach`, `log` or `link`.
- A package of steps is types alone: `Support<{ world; parameterTypes }>` and `ParameterTypes<World>`.

**Code written for `@cucumber/cucumber`** runs in node mode with `cucumberCompatibility("@cucumber/cucumber")` from `@lotun/vitest-cucumber/config` next to `cucumber()`, keeping `this` and Cucumber's tag expressions.

Storybook's addon and Cucumber's runtime are packages of their own, `@lotun/storybook-cucumber` and `@lotun/cucumber-runtime`, each with its changelog.
