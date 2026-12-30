---
"@lotun/vitest-cucumber": patch
---

Steps and hooks get `scenario` and `step`: a doc string is `step.docString`, a table `step.dataTable`, a hook's pickle `scenario.pickle`. A hook's `result` has every error in `errors` (https://lotun-io.github.io/vitest-cucumber/packages/vitest/api#scenario).
Skip with `scenario.skip()`, leave pending with `scenario.pending()`, each with a reason if you like: a returned `"skipped"` or `"pending"` means nothing now, the step passes (https://lotun-io.github.io/vitest-cucumber/guides/support-code/steps#skip-or-leave-pending).
`@tag(!@smoke)` stays whole in `scenario.gherkinDocument`. In node mode, steps of a shared folder with its own copy of the plugin work, and two different versions are an error that says so. In browser mode and Storybook, projects installed with npm or Bun next to `@cucumber/cucumber` run. In Safari, an error from a monorepo's package is at its source. Watch mode reruns when you add or delete a support file outside the root.
