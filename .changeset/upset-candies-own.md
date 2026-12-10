---
"@lotun/vitest-cucumber": patch
---

Cucumber's own support code (`@cucumber/cucumber`'s `Given`, hooks, …, node mode) is now turned on by the support code itself instead of a plugin option: `defineSupport({ compatibility: ["@cucumber/cucumber"] })` in a support file the `import` option lists, written as a literal (the plugin reads it before anything runs). The `compatibility` option is gone: a config still giving it fails with the plugin's error. Cucumber's code without the call fails with a hint to add it; a value the plugin can't read, or a call in a file `import` doesn't list, is an error at the call. Browser mode and Storybook ignore it.

`setWorldConstructor` is no longer supported: make the World with `defineSupport`'s `world` (given the run's context), the run's context with its `context` (given `{ parameters }`). There's no default World or context anymore, compatibility on or off: without them a step's World is `undefined`. Cucumber's `World` takes your own `attach`, `log` and `link`:

```ts
import { World } from "@cucumber/cucumber";
import { defineSupport } from "@lotun/vitest-cucumber";

const attachments = {
  attach: () => undefined,
  log: () => undefined,
  link: () => undefined,
};

defineSupport({
  compatibility: ["@cucumber/cucumber"],
  context: ({ parameters }) => ({ parameters }),
  world: ({ parameters }) =>
    new World({ parameters: structuredClone(parameters), ...attachments }),
});
```

A cucumber step's data table is still cucumber's own `DataTable`.
