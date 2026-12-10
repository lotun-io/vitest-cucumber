---
"@lotun/vitest-cucumber": patch
---

`defineSupport` takes a `context` factory, called once per run with `{ parameters }` (the `worldParameters`), and a `world` factory, called once per scenario with that context. `BeforeAll` and `AfterAll` get the context as their argument, so what `BeforeAll` opens (a browser, a database) is there to close in `AfterAll`. Both factories are optional: without `context` the context is `undefined`, without `world` the World is `undefined`. If the context's factory fails, `BeforeAll` fails with its error, and the run's hooks don't run. With `compatibility: ["@cucumber/cucumber"]`, cucumber's code and the plugin's share one context per run and one World per scenario. Where the support code makes neither, the World is cucumber's `World` and the context cucumber's `{ parameters }`, and a cucumber `BeforeAll` that updates `this.parameters` updates every later World's parameters, as cucumber's docs describe.
