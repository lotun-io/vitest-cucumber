---
"@lotun/vitest-cucumber": patch
---

Cucumber's own support code (`@cucumber/cucumber`'s `Given`, hooks, …) now runs with a second plugin next to `cucumber()`, node mode only:

```ts
import { cucumber, cucumberCompatibility } from "@lotun/vitest-cucumber/config";

export default defineConfig({
  plugins: [
    cucumber({ import: ["features/support/**/*.ts"] }),
    cucumberCompatibility("@cucumber/cucumber"),
  ],
});
```

The `compatibility` option is gone. Every way to `@cucumber/cucumber` gets the plugin's functions: an `import`, a `require`, a package of steps in `node_modules`; its other exports and its subpaths (`@cucumber/cucumber/api`) stay Cucumber's own. A wrong call fails with the plugin's message at the call. A browser project with `cucumberCompatibility()`, or one without `cucumber()`, doesn't start. Without the plugin, Cucumber's code fails with Cucumber's own error.

`setWorldConstructor` is no longer supported: make the World with `defineSupport`'s `world` (given the run's context), the run's context with its `context` (given `{ parameters }`). There's no default World or context anymore: without them a step's World is `undefined`. Cucumber's `World` takes your own `attach`, `log` and `link`:

```ts
import { World } from "@cucumber/cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";

const attachments = {
  attach: () => undefined,
  log: () => undefined,
  link: () => undefined,
};

defineSupport({
  context: ({ parameters }) => ({ parameters }),
  world: ({ parameters }) =>
    new World({ parameters: structuredClone(parameters), ...attachments }),
});
```

A cucumber step's data table is still Cucumber's own `DataTable`.
